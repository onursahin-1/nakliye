using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.IntegrationTests;

public sealed class HealthAndDatabaseTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    /// <summary>
    /// NFR-02 ve R2: oturum açmadan çağrılabilen uçlar yalnızca izin listesindekiler (giriş, sağlık, il/ilçe listesi).
    /// Yeni bir uç `RequireAuthorization` olmadan eklenirse bu test kırılır.
    /// </summary>
    [Fact]
    public void EveryEndpoint_RequiresAuthorization_ExceptTheAllowList()
    {
        string[] anonymous = ["/auth/", "/admin/auth/", "/health/", "/places", "/openapi/", "/scalar"];
        var endpoints = factory.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>().ToList();

        var open = endpoints
            .Where(endpoint => endpoint.Metadata.GetMetadata<IAuthorizeData>() is null || endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            .Select(endpoint => "/" + (endpoint.RoutePattern.RawText ?? string.Empty).TrimStart('/'))
            .Where(route => !anonymous.Any(prefix => route.StartsWith(prefix, StringComparison.Ordinal)))
            .ToList();

        Assert.True(endpoints.Count > 60, $"Beklenenden az uç bulundu: {endpoints.Count}");
        Assert.Empty(open);
    }

    /// <summary>NFR-02: her yanıtta temel güvenlik başlıkları; kişisel veri içerebilecek yanıtlar önbelleğe alınmaz.</summary>
    [Fact]
    public async Task SecurityHeaders_AreSentOnEveryResponse()
    {
        using var client = factory.CreateClient();

        var ok = await client.GetAsync(new Uri("/health/live", UriKind.Relative));
        var unauthorized = await client.GetAsync(new Uri("/me", UriKind.Relative));

        foreach (var response in new[] { ok, unauthorized })
        {
            Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
            Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
            Assert.Equal("no-referrer", response.Headers.GetValues("Referrer-Policy").Single());
            Assert.Equal("same-origin", response.Headers.GetValues("Cross-Origin-Resource-Policy").Single());
            Assert.True(response.Headers.CacheControl?.NoStore);
        }
    }

    /// <summary>NFR-02: geliştirme dışı ortamda HTTP isteği HTTPS'e yönlendirilir; HTTPS yanıtında HSTS vardır.</summary>
    [Fact]
    public async Task OutsideDevelopment_HttpIsRedirected_AndHttpsGetsHsts()
    {
        using var secure = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Security:RequireHttps", "true");
            builder.UseSetting("https_port", "443");
        });
        using var http = secure.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("http://api.nakliye.test") });
        using var https = secure.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://api.nakliye.test") });

        var redirected = await http.GetAsync(new Uri("/health/live", UriKind.Relative));
        var served = await https.GetAsync(new Uri("/health/live", UriKind.Relative));

        Assert.Equal(HttpStatusCode.TemporaryRedirect, redirected.StatusCode);
        Assert.Equal(new Uri("https://api.nakliye.test/health/live"), redirected.Headers.Location);
        Assert.Equal(HttpStatusCode.OK, served.StatusCode);
        Assert.Equal("max-age=31536000; includeSubDomains", served.Headers.GetValues("Strict-Transport-Security").Single());
    }

    [Fact]
    public async Task Live_ReturnsOk()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync(new Uri("/health/live", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Ready_ReturnsHealthy_WhenDatabaseIsReachable()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync(new Uri("/health/ready", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Migrations_InstallPostgis()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var version = await db.Database
            .SqlQueryRaw<string>("SELECT postgis_version() AS \"Value\"")
            .SingleAsync();

        Assert.False(string.IsNullOrWhiteSpace(version));
    }

    [Fact]
    public async Task Job_RoundTripsThroughDatabase()
    {
        Guid jobId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var shipper = await Seed.UserAsync(db, UserRole.Shipper);
            var driver = await Seed.UserAsync(db, UserRole.Driver);
            var listing = await Seed.ListingAsync(db, shipper.Id);
            var job = Job.Match(listing.Id, driver.Id, shipper.Id, 18_500m, 0.03m, Seed.Now);
            job.MarkLoaded(Seed.Now.AddHours(1));
            db.Jobs.Add(job);
            await db.SaveChangesAsync();
            jobId = job.Id;
        }

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var saved = await db.Jobs.SingleAsync(j => j.Id == jobId);

            Assert.Equal(JobStatus.Loaded, saved.Status);
            Assert.Equal(555m, saved.PlatformFee);
            Assert.Equal(17_945m, saved.DriverPayout);
        }
    }

    /// <summary>
    /// TC-03 ve UC-04 5a: aynı ilan için iki onay aynı anda gelir (iki ayrı istek = iki ayrı oturum).
    /// İlki kaydedilir, ikincisini veritabanındaki tekil indeks reddeder (NFR-04).
    /// </summary>
    [Fact]
    public async Task SecondJobForSameListing_IsRejectedByDatabase()
    {
        Guid listingId, shipperId, secondDriverId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var shipper = await Seed.UserAsync(db, UserRole.Shipper);
            var firstDriver = await Seed.UserAsync(db, UserRole.Driver);
            var secondDriver = await Seed.UserAsync(db, UserRole.Driver);
            var listing = await Seed.ListingAsync(db, shipper.Id);
            (listingId, shipperId, secondDriverId) = (listing.Id, shipper.Id, secondDriver.Id);

            db.Jobs.Add(Job.Match(listingId, firstDriver.Id, shipperId, 10_000m, 0.03m, Seed.Now));
            await db.SaveChangesAsync();
        }

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Jobs.Add(Job.Match(listingId, secondDriverId, shipperId, 10_000m, 0.03m, Seed.Now));

            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
    }

    [Fact]
    public async Task JobForUnknownListing_IsRejectedByForeignKey()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var shipper = await Seed.UserAsync(db, UserRole.Shipper);
        var driver = await Seed.UserAsync(db, UserRole.Driver);

        db.Jobs.Add(Job.Match(Guid.NewGuid(), driver.Id, shipper.Id, 10_000m, 0.03m, Seed.Now));

        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }
}
