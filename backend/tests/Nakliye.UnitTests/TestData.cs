using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;

namespace Nakliye.UnitTests;

internal static class TestData
{
    public static readonly DateTimeOffset Now = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);

    /// <summary>Bursa Nilüfer → Ankara Sincan, yarın yükleme, ertesi gün teslim.</summary>
    public static ListingDraft Draft() => new(
        Pickup: new ListingStop("Bursa", "Nilüfer", Region.Marmara, "Nilüfer OSB, Kayapa Cd. 12", Geo.At(40.2156, 28.9408), Now.AddDays(1), Now.AddDays(1).AddHours(3)),
        Delivery: new ListingStop("Ankara", "Sincan", Region.CentralAnatolia, "Sincan 1. OSB, Ahi Evran Cd. 5", Geo.At(39.9659, 32.5627), Now.AddDays(2), Now.AddDays(2).AddHours(4)),
        CargoType: CargoType.DryFood,
        WeightTons: 18m,
        PalletCount: 33,
        RequiredTrailer: TrailerType.Curtainsider,
        AdrClass: null,
        Freight: 18_500m,
        DistanceKm: 385m);

    public static Job CompletedJob(Guid driverId, Guid shipperId)
    {
        var job = Job.Match(Guid.NewGuid(), driverId, shipperId, 18_500m, 0.03m, Now);
        job.MarkLoaded(Now);
        job.StartTransit(Now);
        job.MarkDelivered(Now);
        job.ConfirmDelivery(Now);
        return job;
    }

    public static Job DeliveredJob(Guid driverId, Guid shipperId)
    {
        var job = Job.Match(Guid.NewGuid(), driverId, shipperId, 18_500m, 0.03m, Now);
        job.MarkLoaded(Now);
        job.StartTransit(Now);
        job.MarkDelivered(Now);
        return job;
    }
}
