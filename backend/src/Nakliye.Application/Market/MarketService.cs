using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;

namespace Nakliye.Application.Market;

/// <summary>
/// UC-03: şoför güzergahına göre yük arar. Yükleme yeri başlangıcın, teslim yeri (seçildiyse) varışın çevresinde
/// olan yayındaki ilanlar bulunur; şoförün aracı ve tercihleriyle karşılaştırılır (FR-04, FR-07).
/// </summary>
public sealed class MarketService(
    IUserRepository users,
    IVehicleRepository vehicles,
    IDocumentRepository documents,
    ICompanyRepository companies,
    IListingRepository listings,
    IMarketQuery market,
    IRatingRepository ratings,
    IJobRepository jobs,
    PricingSettings pricing,
    IClock clock)
{
    public const int MaxRadiusKm = 300;
    public const int MaxWindowDays = 15;

    /// <summary>Dönüş yükleri teslim yerinin bu kadar çevresinde aranır.</summary>
    public const int ReturnRadiusKm = 50;

    /// <summary>Dönüş yükü, teslimden sonraki bu kadar gün içinde yüklenmeli.</summary>
    public const int ReturnWindowDays = 3;

    /// <summary>UC-11: iş ekranındaki dönüş yükü listesinde en fazla bu kadar ilan.</summary>
    public const int ReturnSuggestionLimit = 10;

    private const int SearchLimit = 100;
    private const int ReturnLimit = 3;

    /// <summary>Askıya alınan ya da kapatılan işverenin ilanı şoföre gösterilmez (yanıt veremez).</summary>
    internal static async Task<bool> ShipperIsActiveAsync(IUserRepository users, Guid shipperId, CancellationToken cancellationToken) =>
        (await users.FindByIdAsync(shipperId, cancellationToken))?.Status == UserStatus.Active;

    private Task<bool> ShipperIsActiveAsync(Guid shipperId, CancellationToken cancellationToken) =>
        ShipperIsActiveAsync(users, shipperId, cancellationToken);

    public async Task<MarketPage> SearchAsync(Guid driverId, MarketSearchInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        await LoadDriverAsync(driverId, cancellationToken);
        var criteria = Criteria(input);
        var fit = await DriverFitAsync(driverId, cancellationToken);
        var hits = await market.SearchAsync(criteria, cancellationToken);
        var shippers = await ShippersAsync(hits.Select(hit => hit.Listing.ShipperId), cancellationToken);

        var all = hits.Select(hit => ToView(hit.Listing, hit.DistanceToPickupKm, fit, shippers)).ToList();
        var shown = input.MatchOnly ? all.Where(view => view.Fits).ToList() : all;
        return new MarketPage(fit is not null, Sort(shown, input.Sort), all.Count - shown.Count);
    }

    /// <param name="origin">Verilirse yükleme yerine uzaklık hesaplanır.</param>
    public async Task<MarketDetailView> DetailAsync(Guid driverId, Guid listingId, Point? origin, CancellationToken cancellationToken)
    {
        await LoadDriverAsync(driverId, cancellationToken);
        var listing = await listings.FindAsync(listingId, cancellationToken);
        if (listing is null || listing.Status != ListingStatus.Published || listing.PickupTo <= clock.UtcNow
            || !await ShipperIsActiveAsync(listing.ShipperId, cancellationToken))
        {
            throw new AppException(AppErrorCode.NotFound, "Bu ilan artık yayında değil.");
        }

        var fit = await DriverFitAsync(driverId, cancellationToken);
        var returns = (await ReturnHitsAsync(listing, fit, cancellationToken))
            .OrderBy(hit => hit.Listing.PickupFrom)
            .Take(ReturnLimit)
            .ToList();
        var shippers = await ShippersAsync(returns.Select(hit => hit.Listing.ShipperId).Append(listing.ShipperId), cancellationToken);
        var away = origin is null ? 0 : Geo.StraightKm(origin, listing.PickupPoint);

        return new MarketDetailView(
            ToView(listing, away, fit, shippers),
            Listing.MinTransitHours(listing.DistanceKm),
            pricing.PlatformFeeRate,
            fit is null ? [] : ListingFit.Check(listing, fit),
            fit is null ? null : new DriverFitView(fit.Trailer, fit.CapacityTons, fit.CargoTypes, fit.AdrClasses, fit.AdrDocumentValid, fit.Regions, fit.MaxDistanceKm),
            returns.Select(hit => ToView(hit.Listing, hit.DistanceToPickupKm, fit, shippers)).ToList());
    }

    /// <summary>
    /// UC-11 adım 2–3: şoförün devam eden işinin teslim noktasından çıkan, teslimden sonra yüklenecek ve şoföre uyan
    /// ilanlar; teslim noktasına yakın olan, sonra şoföre geçecek tutarı yüksek olan önce.
    /// </summary>
    public async Task<IReadOnlyList<MarketListingView>> ReturnLoadsForJobAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        if (job is null || job.DriverId != driverId)
        {
            throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        }

        if (job.Status is JobStatus.Completed or JobStatus.Cancelled)
        {
            throw new AppException(AppErrorCode.Conflict, "Dönüş yükü önerileri devam eden işler içindir.");
        }

        var listing = await listings.FindAsync(job.ListingId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İşin ilanı bulunamadı.");
        var fit = await DriverFitAsync(driverId, cancellationToken);
        var hits = await ReturnHitsAsync(listing, fit, cancellationToken);
        var shippers = await ShippersAsync(hits.Select(hit => hit.Listing.ShipperId), cancellationToken);
        return hits
            .Select(hit => ToView(hit.Listing, hit.DistanceToPickupKm, fit, shippers))
            .OrderBy(view => view.DistanceToPickupKm)
            .ThenByDescending(view => view.DriverPayout)
            .Take(ReturnSuggestionLimit)
            .ToList();
    }

    private async Task LoadDriverAsync(Guid driverId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(driverId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        if (user.Role != UserRole.Driver)
        {
            throw new AppException(AppErrorCode.Forbidden, "Yük pazarı şoförler içindir.");
        }

        if (user.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Hesabın onaylanınca yük arayabilirsin.");
        }
    }

    private MarketCriteria Criteria(MarketSearchInput input)
    {
        var now = clock.UtcNow;
        Check(input.RadiusKm is >= 1 and <= MaxRadiusKm, $"Yarıçap 1 ile {MaxRadiusKm} km arasında olmalı.");
        Check(input.From < input.Until, "Tarih aralığı geçersiz.");
        Check(input.Until > now, "Tarih aralığı geçmişte kalıyor.");
        Check(input.Until - input.From <= TimeSpan.FromDays(MaxWindowDays), $"Tarih aralığı en fazla {MaxWindowDays} gün olabilir.");
        Check(Enum.IsDefined(input.Sort), "Sıralama geçersiz.");

        var province = string.IsNullOrWhiteSpace(input.DestinationProvince) ? null : input.DestinationProvince.Trim();
        Point? destination = null;
        if (province is null && input.DestinationLatitude is { } lat && input.DestinationLongitude is { } lng)
        {
            Check(input.DestinationRadiusKm is >= 1 and <= MaxRadiusKm, $"Varış yarıçapı 1 ile {MaxRadiusKm} km arasında olmalı.");
            destination = Point(lat, lng);
        }

        return new MarketCriteria(
            Point(input.OriginLatitude, input.OriginLongitude),
            input.RadiusKm,
            destination,
            destination is null ? null : input.DestinationRadiusKm,
            province,
            input.From.ToUniversalTime(),
            input.Until.ToUniversalTime(),
            now,
            SearchLimit);
    }

    private static Point Point(double latitude, double longitude)
    {
        try
        {
            return Geo.At(latitude, longitude);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Validation, error.Message, innerException: error);
        }
    }

    private static void Check(bool condition, string message)
    {
        if (!condition)
        {
            throw new AppException(AppErrorCode.Validation, message);
        }
    }

    /// <summary>Aracı ve tercihleri kayıtlı değilse null (UC-01 tamamlanmamış).</summary>
    private Task<DriverFit?> DriverFitAsync(Guid driverId, CancellationToken cancellationToken) =>
        DriverFitReader.ReadAsync(users, vehicles, documents, clock.UtcNow, driverId, cancellationToken);

    /// <summary>Teslim yerinin çevresinde, teslimden sonraki günlerde yüklenecek ve şoföre uyan ilanlar (sırasız).</summary>
    private async Task<List<MarketHit>> ReturnHitsAsync(Listing listing, DriverFit? fit, CancellationToken cancellationToken)
    {
        var criteria = new MarketCriteria(
            listing.DeliveryPoint,
            ReturnRadiusKm,
            null,
            null,
            null,
            listing.DeliveryFrom.ToUniversalTime(),
            listing.DeliveryTo.AddDays(ReturnWindowDays).ToUniversalTime(),
            clock.UtcNow,
            SearchLimit);
        var hits = await market.SearchAsync(criteria, cancellationToken);
        return hits
            .Where(hit => hit.Listing.Id != listing.Id && (fit is null || ListingFit.Unmet(hit.Listing, fit).Count == 0))
            .ToList();
    }

    /// <summary>İlanlardaki işverenlerin firma adı ve puan özeti (UC-06).</summary>
    private async Task<ShipperInfo> ShippersAsync(IEnumerable<Guid> shipperIds, CancellationToken cancellationToken)
    {
        var ids = shipperIds.Distinct().ToList();
        var list = await companies.ListAsync(ids, cancellationToken);
        var summaries = await ratings.SummarizeAsync(ids, cancellationToken);
        return new ShipperInfo(
            list.ToDictionary(company => company.UserId, company => company.Name),
            summaries.ToDictionary(summary => summary.UserId));
    }

    private static List<MarketListingView> Sort(List<MarketListingView> items, MarketSort sort) => sort switch
    {
        MarketSort.Payout => items.OrderByDescending(view => view.DriverPayout).ToList(),
        MarketSort.PerKm => items.OrderByDescending(view => view.PayoutPerKm).ToList(),
        MarketSort.Earliest => items.OrderBy(view => view.Pickup.From).ToList(),
        MarketSort.ShipperRating => items
            .OrderByDescending(view => view.ShipperRating ?? 0)
            .ThenByDescending(view => view.ShipperRatingCount)
            .ThenBy(view => view.DistanceToPickupKm)
            .ToList(),
        _ => items.OrderBy(view => view.DistanceToPickupKm).ToList(),
    };

    private MarketListingView ToView(Listing listing, double awayKm, DriverFit? fit, ShipperInfo shippers)
    {
        var split = FreightPricing.Split(listing.Freight, pricing.PlatformFeeRate);
        var unmet = fit is null ? [] : ListingFit.Unmet(listing, fit);
        var rating = shippers.Ratings.GetValueOrDefault(listing.ShipperId);
        return new MarketListingView(
            listing.Id,
            new MarketStop(listing.PickupProvince, listing.PickupDistrict, listing.PickupRegion,
                Rough(listing.PickupPoint.Y), Rough(listing.PickupPoint.X), listing.PickupFrom, listing.PickupTo),
            new MarketStop(listing.DeliveryProvince, listing.DeliveryDistrict, listing.DeliveryRegion,
                Rough(listing.DeliveryPoint.Y), Rough(listing.DeliveryPoint.X), listing.DeliveryFrom, listing.DeliveryTo),
            listing.CargoType,
            listing.WeightTons,
            listing.PalletCount,
            listing.RequiredTrailer,
            listing.AdrClass,
            listing.DistanceKm,
            listing.Freight,
            split.PlatformFee,
            split.DriverPayout,
            decimal.Round(split.DriverPayout / listing.DistanceKm, 2),
            Math.Round(awayKm, 1),
            shippers.Names.TryGetValue(listing.ShipperId, out var name) ? name : string.Empty,
            fit is not null && unmet.Count == 0,
            unmet,
            listing.CreatedAt,
            rating?.Average,
            rating?.Count ?? 0,
            listing.ShipperId);
    }

    /// <summary>Yaklaşık 1 km: açık adres eşleşmeden önce paylaşılmaz.</summary>
    private static double Rough(double degrees) => Math.Round(degrees, 2);

    private sealed record ShipperInfo(Dictionary<Guid, string> Names, Dictionary<Guid, RatingSummary> Ratings);
}
