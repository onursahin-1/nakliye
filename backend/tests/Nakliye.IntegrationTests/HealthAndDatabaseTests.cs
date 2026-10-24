using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Jobs;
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
        var now = new DateTimeOffset(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);
        var job = Job.Match(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 18_500m, 0.03m, now);
        job.MarkLoaded(now.AddHours(1));

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Jobs.Add(job);
            await db.SaveChangesAsync();
        }

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var saved = await db.Jobs.SingleAsync(j => j.Id == job.Id);

            Assert.Equal(JobStatus.Loaded, saved.Status);
            Assert.Equal(555m, saved.PlatformFee);
            Assert.Equal(17_945m, saved.DriverPayout);
        }
    }

    [Fact]
    public async Task SecondJobForSameListing_IsRejectedByDatabase()
    {
        var now = new DateTimeOffset(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);
        var listingId = Guid.NewGuid();

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Jobs.Add(Job.Match(listingId, Guid.NewGuid(), Guid.NewGuid(), 10_000m, 0.03m, now));
        await db.SaveChangesAsync();

        db.Jobs.Add(Job.Match(listingId, Guid.NewGuid(), Guid.NewGuid(), 10_000m, 0.03m, now));
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }
}
