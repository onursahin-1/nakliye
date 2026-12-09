using System.Globalization;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.IntegrationTests;

/// <summary>Entegrasyon testleri için gerçek ilişkilere uyan kayıtlar oluşturur.</summary>
internal static class Seed
{
    public static readonly DateTimeOffset Now = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);

    /// <summary>Bursa, Nilüfer OSB.</summary>
    public static readonly (double Lat, double Lon) Bursa = (40.2156, 28.9408);

    public static string RandomPhone() =>
        "+905" + Random.Shared.NextInt64(100_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture);

    private static int _plateSeq = 999;

    /// <summary>
    /// Test çalışması boyunca benzersiz plaka üretir. Rastgele sayı iki testte aynı plakayı
    /// verip "Bu plaka başka bir şoförün aracında kayıtlı" (409) hatasına yol açabiliyordu.
    /// </summary>
    public static string UniquePlate(string prefix) =>
        $"{prefix} {Interlocked.Increment(ref _plateSeq).ToString(CultureInfo.InvariantCulture)}";

    /// <summary>Kontrol hanesi tutan rastgele VKN.</summary>
    public static string RandomTaxNumber()
    {
        var first9 = Random.Shared.NextInt64(100_000_000, 999_999_999).ToString(CultureInfo.InvariantCulture);
        return first9 + Vkn.CheckDigit(first9).ToString(CultureInfo.InvariantCulture);
    }

    public static async Task<User> UserAsync(AppDbContext db, UserRole role)
    {
        var user = User.Register(RandomPhone(), role, Now);
        user.Activate();
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    public static async Task<Listing> ListingAsync(AppDbContext db, Guid shipperId, (double Lat, double Lon)? pickup = null)
    {
        var (lat, lon) = pickup ?? Bursa;
        var draft = new ListingDraft(
            new ListingStop("Bursa", "Nilüfer", Region.Marmara, "Nilüfer OSB, Bursa", Geo.At(lat, lon), Now.AddDays(1), Now.AddDays(1).AddHours(3)),
            new ListingStop("Ankara", "Sincan", Region.CentralAnatolia, "Sincan OSB, Ankara", Geo.At(39.9659, 32.5627), Now.AddDays(2), Now.AddDays(2).AddHours(4)),
            CargoType.DryFood, 18m, 33, TrailerType.Curtainsider, null, 18_500m, 385m);
        var listing = Listing.Publish(shipperId, draft, Now);
        db.Listings.Add(listing);
        await db.SaveChangesAsync();
        return listing;
    }

    public static async Task<Job> CompletedJobAsync(AppDbContext db)
    {
        var shipper = await UserAsync(db, UserRole.Shipper);
        var driver = await UserAsync(db, UserRole.Driver);
        var listing = await ListingAsync(db, shipper.Id);
        var job = Job.Match(listing.Id, driver.Id, shipper.Id, listing.Freight, 0.03m, Now);
        job.MarkLoaded(Now);
        job.StartTransit(Now);
        job.MarkDelivered(Now);
        job.ConfirmDelivery(Now);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();
        return job;
    }
}
