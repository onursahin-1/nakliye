using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Matching;

/// <summary>Bir işi ilanı, iki tarafın iletişim bilgisi ve şoförün aracıyla birlikte ekrana hazırlar.</summary>
internal sealed class JobViewFactory(
    IUserRepository users,
    ICompanyRepository companies,
    IVehicleRepository vehicles,
    IListingRepository listings,
    IJobRepository jobs)
{
    private const string ClosedAccount = "Kapatılmış hesap";

    public async Task<JobView> BuildAsync(Job job, CancellationToken cancellationToken)
    {
        var listing = await listings.FindAsync(job.ListingId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İşin ilanı bulunamadı.");
        var parties = await users.ListByIdsAsync([job.DriverId, job.ShipperId], cancellationToken);
        var company = await companies.FindAsync(job.ShipperId, cancellationToken);
        var vehicle = await vehicles.FindForDriverAsync(job.DriverId, cancellationToken);
        var events = await jobs.ListEventsAsync(job.Id, cancellationToken);
        var dispute = await jobs.FindDisputeAsync(job.Id, cancellationToken);

        return new JobView(
            job.Id,
            job.ListingId,
            job.Status,
            job.StatusChangedAt,
            PickupOf(listing),
            DeliveryOf(listing),
            listing.CargoType,
            listing.WeightTons,
            listing.PalletCount,
            listing.RequiredTrailer,
            listing.AdrClass,
            listing.DistanceKm,
            job.Freight,
            job.PlatformFee,
            job.DriverPayout,
            ShipperOf(job, parties, company),
            DriverOf(job, parties),
            VehicleOf(vehicle),
            events.Select(item => EventOf(job, item)).ToList(),
            job.AutoConfirmAt,
            DisputeViews.ViewOf(job, dispute, events),
            job.ArrivedAtPickupAt,
            job.EstimatedArrivalAt,
            job.DelayReason);
    }

    private static PartyView ShipperOf(Job job, IReadOnlyList<User> parties, Company? company)
    {
        var shipper = parties.FirstOrDefault(user => user.Id == job.ShipperId);
        return new PartyView(job.ShipperId, company?.Name ?? ClosedAccount, shipper?.FullName, shipper?.Phone ?? string.Empty);
    }

    private static PartyView DriverOf(Job job, IReadOnlyList<User> parties)
    {
        var driver = parties.FirstOrDefault(user => user.Id == job.DriverId);
        return new PartyView(job.DriverId, driver?.FullName ?? ClosedAccount, null, driver?.Phone ?? string.Empty);
    }

    private static VehicleView? VehicleOf(Vehicle? vehicle) =>
        vehicle is null ? null : new VehicleView(vehicle.Plate, vehicle.TrailerType, vehicle.CapacityTons);

    private static JobEventView EventOf(Job job, JobStatusEvent item) =>
        new(item.Id, item.Status, item.OccurredAt, ActorOf(job, item.ActorId), item.PhotoKey is not null, item.Note);

    /// <summary>"driver", "shipper" ya da UC-14 kararını veren yönetici için "admin".</summary>
    private static string ActorOf(Job job, Guid actorId)
    {
        if (actorId == job.DriverId)
        {
            return "driver";
        }

        return actorId == job.ShipperId ? "shipper" : "admin";
    }

    private static JobStopView PickupOf(Listing listing) =>
        new(listing.PickupProvince, listing.PickupDistrict, listing.PickupAddress,
            listing.PickupPoint.Y, listing.PickupPoint.X, listing.PickupFrom, listing.PickupTo);

    private static JobStopView DeliveryOf(Listing listing) =>
        new(listing.DeliveryProvince, listing.DeliveryDistrict, listing.DeliveryAddress,
            listing.DeliveryPoint.Y, listing.DeliveryPoint.X, listing.DeliveryFrom, listing.DeliveryTo);
}
