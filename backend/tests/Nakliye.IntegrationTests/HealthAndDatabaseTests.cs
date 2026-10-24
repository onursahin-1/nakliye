using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.IntegrationTests;

public sealed class HealthAndDatabaseTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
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
