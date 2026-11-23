using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;
using Npgsql;

namespace Nakliye.IntegrationTests;

/// <summary>Veri modelinin veritabanında doğru kurulduğunu ve kısıtların çalıştığını doğrular.</summary>
public sealed class DataModelTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly string[] ExpectedTables =
    [
        "account_events", "companies", "disputes", "document_files", "document_reviews", "documents", "driver_profiles", "job_requests", "job_status_events", "jobs",
        "listings", "messages", "notifications", "otp_challenges", "payments", "push_devices", "ratings", "refresh_tokens", "users", "vehicles",
    ];

    private AppDbContext NewDb(out IServiceScope scope)
    {
        scope = factory.Services.CreateScope();
        return scope.ServiceProvider.GetRequiredService<AppDbContext>();
    }

    [Fact]
    public async Task Migrations_CreateAllTables()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var tables = await db.Database
                .SqlQueryRaw<string>(
                    "SELECT table_name AS \"Value\" FROM information_schema.tables " +
                    "WHERE table_schema = 'public' AND table_type = 'BASE TABLE' " +
                    "AND table_name NOT IN ('__EFMigrationsHistory', 'spatial_ref_sys')")
                .ToListAsync();

            Assert.Equal(ExpectedTables, tables.Order(StringComparer.Ordinal));
        }
    }

    /// <summary>FR-07 yarıçap araması: 50 km içindeki ilan bulunur, dışındaki bulunmaz (ST_DWithin + GiST).</summary>
    [Fact]
    public async Task RadiusSearch_FindsListingsWithinDistance()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var shipper = await Seed.UserAsync(db, UserRole.Shipper);
            var listing = await Seed.ListingAsync(db, shipper.Id);

            // Yaklaşık 40 km ve 60 km kuzeyde iki arama noktası (1° enlem ≈ 111 km).
            var near = Geo.At(Seed.Bursa.Lat + 0.36, Seed.Bursa.Lon);
            var far = Geo.At(Seed.Bursa.Lat + 0.54, Seed.Bursa.Lon);

            var foundNear = await db.Listings.AnyAsync(l => l.Id == listing.Id && l.PickupPoint.IsWithinDistance(near, 50_000));
            var foundFar = await db.Listings.AnyAsync(l => l.Id == listing.Id && l.PickupPoint.IsWithinDistance(far, 50_000));

            Assert.True(foundNear);
            Assert.False(foundFar);
        }
    }

    /// <summary>Tercih dizileri integer[] olarak saklanır ve içerik sorgusu veritabanında çalışır.</summary>
    [Fact]
    public async Task DriverPreferences_RoundTrip_AndAreQueryable()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var driver = await Seed.UserAsync(db, UserRole.Driver);
            var profile = DriverProfile.CreateFor(driver.Id);
            profile.UpdatePreferences(TrailerType.Curtainsider, [AdrClass.FlammableLiquids, AdrClass.Corrosives], [CargoType.DryFood, CargoType.Fragile], [Region.Marmara, Region.Aegean], 1200);
            db.DriverProfiles.Add(profile);
            await db.SaveChangesAsync();

            var matches = await db.DriverProfiles
                .Where(p => p.UserId == driver.Id && p.AdrClasses.Contains(AdrClass.FlammableLiquids) && p.Regions.Contains(Region.Aegean))
                .CountAsync();

            Assert.Equal(1, matches);
        }
    }

    [Fact]
    public async Task DuplicatePhone_IsRejected()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var phone = Seed.RandomPhone();
            db.Users.Add(User.Register(phone, UserRole.Driver, Seed.Now));
            await db.SaveChangesAsync();

            db.Users.Add(User.Register(phone, UserRole.Shipper, Seed.Now));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
    }

    [Fact]
    public async Task DriverCanRequestSameListingOnlyOnce()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var shipper = await Seed.UserAsync(db, UserRole.Shipper);
            var driver = await Seed.UserAsync(db, UserRole.Driver);
            var listing = await Seed.ListingAsync(db, shipper.Id);

            db.JobRequests.Add(JobRequest.Create(listing.Id, driver.Id, JobRequestDirection.DriverRequest, Seed.Now));
            await db.SaveChangesAsync();

            db.JobRequests.Add(JobRequest.Create(listing.Id, driver.Id, JobRequestDirection.ShipperOffer, Seed.Now));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
    }

    /// <summary>TC-09: aynı iş için ikinci puan reddedilir (FR-14).</summary>
    [Fact]
    public async Task SecondRatingForSameJob_IsRejected()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var job = await Seed.CompletedJobAsync(db);
            db.Ratings.Add(Rating.Give(job, job.DriverId, new RatingScores(5, 5, 4, 5), "Sorunsuz", Seed.Now));
            await db.SaveChangesAsync();

            db.Ratings.Add(Rating.Give(job, job.DriverId, new RatingScores(1, 1, 1, 1), null, Seed.Now));
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
    }

    /// <summary>Uygulama kodu atlanıp veritabanına doğrudan yazılsa bile 1–5 dışı puan kabul edilmez.</summary>
    [Fact]
    public async Task CheckConstraint_BlocksOutOfRangeScore()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var job = await Seed.CompletedJobAsync(db);
            var rating = Rating.Give(job, job.ShipperId, new RatingScores(4, 4, 4, 4), null, Seed.Now);
            db.Ratings.Add(rating);
            await db.SaveChangesAsync();

            var error = await Assert.ThrowsAsync<PostgresException>(() =>
                db.Database.ExecuteSqlAsync($"UPDATE ratings SET overall = 6 WHERE id = {rating.Id}"));

            Assert.Equal("ck_ratings_overall", error.ConstraintName);
        }
    }

    [Fact]
    public async Task JobChildren_RoundTrip()
    {
        var db = NewDb(out var scope);
        using (scope)
        {
            var job = await Seed.CompletedJobAsync(db);
            db.JobStatusEvents.Add(JobStatusEvent.Record(job, job.DriverId, "photos/teslim.jpg"));
            db.Payments.Add(Payment.Record(job.Id, PaymentType.Hold, job.Freight, "FAKE-1", Seed.Now));
            db.Payments.Add(Payment.Record(job.Id, PaymentType.Release, job.DriverPayout, "FAKE-1", Seed.Now));
            db.Messages.Add(Message.Send(job, job.DriverId, "Teslim ettim.", null, Seed.Now));
            await db.SaveChangesAsync();

            Assert.Equal(2, await db.Payments.CountAsync(p => p.JobId == job.Id));
            Assert.Equal(1, await db.JobStatusEvents.CountAsync(e => e.JobId == job.Id && e.Status == JobStatus.Completed));
            Assert.Equal(1, await db.Messages.CountAsync(m => m.JobId == job.Id));
        }
    }
}
