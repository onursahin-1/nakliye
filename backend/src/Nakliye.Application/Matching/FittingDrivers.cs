using Nakliye.Application.Abstractions;
using Nakliye.Application.Market;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Matching;

/// <summary>
/// Bir ilana uyan şoförler: hesabı aktif; aracı, belgeleri ve tercihleri ilana uyuyor (FR-08) ve o saatlerde başka işi yok.
/// UC-10 aday listesi ve UC-02 adım 9'daki yeni ilan bildirimi (FR-16) aynı kuralı kullanır.
/// </summary>
public sealed class FittingDrivers(
    IUserRepository users,
    IVehicleRepository vehicles,
    IDocumentRepository documents,
    IJobRepository jobs)
{
    /// <summary>İlanın dorse tipindeki aktif şoförlerden ilana uyanlar; en fazla <paramref name="limit"/> kişi.</summary>
    public async Task<IReadOnlyList<Guid>> ListAsync(Listing listing, DateTimeOffset now, int limit, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(listing);
        var fitting = new List<Guid>();
        foreach (var driverId in await vehicles.ListActiveDriverIdsWithTrailerAsync(listing.RequiredTrailer, cancellationToken))
        {
            if (fitting.Count >= limit)
            {
                break;
            }

            if (await FitsAsync(driverId, listing, now, cancellationToken))
            {
                fitting.Add(driverId);
            }
        }

        return fitting;
    }

    public async Task<bool> FitsAsync(Guid driverId, Listing listing, DateTimeOffset now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(listing);
        var driver = await users.FindByIdAsync(driverId, cancellationToken);
        if (driver is null || driver.Role != UserRole.Driver || driver.Status != UserStatus.Active)
        {
            return false;
        }

        var fit = await DriverFitReader.ReadAsync(users, vehicles, documents, now, driverId, cancellationToken);
        return fit is not null
            && ListingFit.Unmet(listing, fit).Count == 0
            && !await jobs.DriverIsBusyAsync(driverId, listing.PickupFrom, listing.DeliveryTo, cancellationToken);
    }
}
