using Nakliye.Application.Abstractions;
using Nakliye.Application.Market;
using Nakliye.Domain.Jobs;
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

    public async Task<bool> FitsAsync(Guid driverId, Listing listing, DateTimeOffset now, CancellationToken cancellationToken) =>
        await VehicleAndPreferencesFitAsync(driverId, listing, now, cancellationToken)
        && !await jobs.DriverIsBusyAsync(driverId, listing.PickupFrom, listing.DeliveryTo, cancellationToken);

    /// <summary>
    /// UC-11 1a/2a: yeni ilan, devam eden bir işin dönüş yükü olarak hangi şoförlere uyuyor? İşin teslim noktası ilanın
    /// yükleme yerine 50 km'den yakın ve teslim ile yükleme arası en fazla 3 gün. Şoför zaten o işte olduğu için takvim
    /// çakışması burada aranmaz (dönüş yükü listesindeki kuralla aynı); talep edince UC-04 2a yine denetlenir.
    /// </summary>
    /// <returns>Şoför başına bir iş (teslim noktası ilana en yakın olan).</returns>
    public async Task<IReadOnlyList<Job>> ListReturnLoadJobsAsync(Listing listing, DateTimeOffset now, int limit, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(listing);
        var candidates = await jobs.ListReturnLoadCandidatesAsync(
            listing.PickupPoint,
            MarketService.ReturnRadiusKm,
            listing.PickupFrom,
            listing.PickupTo,
            TimeSpan.FromDays(MarketService.ReturnWindowDays),
            limit,
            cancellationToken);
        var chosen = new List<Job>();
        foreach (var job in candidates.DistinctBy(job => job.DriverId))
        {
            if (await VehicleAndPreferencesFitAsync(job.DriverId, listing, now, cancellationToken))
            {
                chosen.Add(job);
            }
        }

        return chosen;
    }

    private async Task<bool> VehicleAndPreferencesFitAsync(Guid driverId, Listing listing, DateTimeOffset now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(listing);
        var driver = await users.FindByIdAsync(driverId, cancellationToken);
        if (driver is null || driver.Role != UserRole.Driver || driver.Status != UserStatus.Active)
        {
            return false;
        }

        var fit = await DriverFitReader.ReadAsync(users, vehicles, documents, now, driverId, cancellationToken);
        return fit is not null && ListingFit.Unmet(listing, fit).Count == 0;
    }
}
