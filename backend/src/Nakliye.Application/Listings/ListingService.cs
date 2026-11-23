using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;

namespace Nakliye.Application.Listings;

/// <summary>
/// UC-02: işveren yük ilanı oluşturur; UC-09: eşleşmeden önce düzenler ya da gerekçesiyle iptal eder.
/// Mesafe, önerilen fiyat ve platform payı sunucuda hesaplanır; istemcinin gönderdiği mesafeye güvenilmez.
/// </summary>
public sealed class ListingService(
    IUserRepository users,
    IListingRepository listings,
    IJobRequestRepository requests,
    IPlaceDirectory places,
    IRouteDistance routes,
    PricingSettings pricing,
    FittingDrivers fitting,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Haritadaki iğne, seçilen ilçenin merkezinden en fazla bu kadar uzak olabilir.</summary>
    public const double MaxPinDistanceKm = 40;

    public const int MinCancelReasonLength = 5;

    public IReadOnlyList<Province> Provinces => places.Provinces;

    public async Task<QuoteView> QuoteAsync(Guid shipperId, QuoteInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        await LoadShipperAsync(shipperId, cancellationToken);
        var (_, pickup) = Locate(input.PickupDistrictId, input.PickupPin, "Yükleme");
        var (_, delivery) = Locate(input.DeliveryDistrictId, input.DeliveryPin, "Teslim");
        var route = await routes.MeasureAsync(pickup, delivery, cancellationToken);

        var price = input.Trailer is { } trailer ? Suggest(route.RoadKm, trailer, input.Adr) : null;
        var split = input.Freight is > 0 ? FreightPricing.Split(input.Freight.Value, pricing.PlatformFeeRate) : null;
        return new QuoteView(
            route.StraightKm,
            route.RoadKm,
            route.Method,
            Listing.MinTransitHours(route.RoadKm),
            price is null ? null : new PriceView(price.Low, price.High, RateFor(input.Trailer!.Value)),
            pricing.PlatformFeeRate,
            split,
            price is not null && split is not null && price.IsBelow(split.Freight));
    }

    public async Task<PublishResult> CreateAsync(Guid shipperId, CreateListingInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(input.Pickup);
        ArgumentNullException.ThrowIfNull(input.Delivery);
        ArgumentNullException.ThrowIfNull(input.Cargo);
        await LoadActiveShipperAsync(shipperId, cancellationToken);
        var draft = await DraftOfAsync(input, cancellationToken);
        var now = clock.UtcNow;
        var listing = Listing.Publish(shipperId, draft, now);
        listings.Add(listing);
        await AlertDriversAsync(listing, now, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return ResultOf(listing);
    }

    /// <summary>
    /// UC-09 adım 2–5: tarihler, yük ve navlun UC-02 kurallarıyla yeniden doğrulanır. Bekleyen şoför talepleri "ilan değişti"
    /// olarak kapanır; şoför yeni koşulları görüp yeniden talep gönderir (yeniden onay).
    /// </summary>
    public async Task<PublishResult> UpdateAsync(Guid shipperId, Guid listingId, ReviseListingInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(input.Cargo);
        await LoadActiveShipperAsync(shipperId, cancellationToken);
        var listing = await OpenListingAsync(shipperId, listingId, "düzenlenemez", cancellationToken);
        var now = clock.UtcNow;
        listing.Revise(RevisedDraft(listing, input), now);
        var affected = await CloseRequestsAsync(listing.Id, now, request => request.Supersede(), cancellationToken);
        notifier.ListingRevised(affected, listing);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return ResultOf(listing);
    }

    /// <summary>UC-09 2a: işveren gerekçesiyle iptal eder; bekleyen talepler "ilan iptal edildi" olarak kapanır.</summary>
    public async Task<ListingView> CancelAsync(Guid shipperId, Guid listingId, string reason, CancellationToken cancellationToken)
    {
        await LoadShipperAsync(shipperId, cancellationToken);
        var listing = await OpenListingAsync(shipperId, listingId, "iptal edilemez", cancellationToken);
        var text = (reason ?? string.Empty).Trim();
        if (text.Length is < MinCancelReasonLength or > Listing.MaxCancelReasonLength)
        {
            throw new AppException(AppErrorCode.Validation, $"İptal gerekçesi {MinCancelReasonLength} ile {Listing.MaxCancelReasonLength} karakter arasında olmalı.");
        }

        var now = clock.UtcNow;
        listing.Cancel(text);
        var affected = await CloseRequestsAsync(listing.Id, now, request => request.CloseForCancelledListing(), cancellationToken);
        notifier.ListingCancelled(affected, listing);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return ToView(listing);
    }

    public async Task<IReadOnlyList<ListingView>> ListMineAsync(Guid shipperId, CancellationToken cancellationToken)
    {
        await LoadShipperAsync(shipperId, cancellationToken);
        var mine = await listings.ListByShipperAsync(shipperId, cancellationToken);
        return mine.Select(ToView).ToList();
    }

    private async Task LoadActiveShipperAsync(Guid shipperId, CancellationToken cancellationToken)
    {
        var shipper = await LoadShipperAsync(shipperId, cancellationToken);
        if (shipper.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Hesabın onaylanınca ilan yayınlayabilirsin.");
        }
    }

    /// <summary>İşverenin yayındaki ilanı. Başkasının ilanı 404 (R2); eşleşmiş ya da kapanmış ilan 409 (UC-09 1a).</summary>
    private async Task<Listing> OpenListingAsync(Guid shipperId, Guid listingId, string action, CancellationToken cancellationToken)
    {
        var listing = await listings.FindAsync(listingId, cancellationToken);
        if (listing is null || listing.ShipperId != shipperId)
        {
            throw new AppException(AppErrorCode.NotFound, "İlan bulunamadı.");
        }

        return listing.Status == ListingStatus.Published
            ? listing
            : throw new AppException(AppErrorCode.Conflict, $"Eşleşmiş ya da kapanmış ilan {action}. Eşleşmiş işte sorun varsa iş ekranından itiraz açabilirsin.");
    }

    /// <summary>İlanın bekleyen talepleri; süresi geçmiş olanlar önce düşürülür.</summary>
    /// <summary>
    /// UC-02 adım 9 (FR-16): tercihleri uyan şoförlere "uygun yük"; UC-11 2a: ilan, devam eden bir işin dönüş yükü olan
    /// şoförlere "dönüş yükü" (bunlara ayrıca "uygun yük" gitmez). Bildirimler ilanla aynı kayıtta yazılır.
    /// </summary>
    private async Task AlertDriversAsync(Listing listing, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var returnJobs = await fitting.ListReturnLoadJobsAsync(listing, now, Notifier.MaxListingAlerts, cancellationToken);
        foreach (var job in returnJobs)
        {
            notifier.ReturnLoadMatch(job, listing);
        }

        var told = returnJobs.Select(job => job.DriverId).ToHashSet();
        var fittingDrivers = await fitting.ListAsync(listing, now, Notifier.MaxListingAlerts, cancellationToken);
        notifier.ListingMatch(fittingDrivers.Where(driverId => !told.Contains(driverId)), listing);
    }

    /// <returns>Bekleyen talebi ya da teklifi kapanan şoförler (FR-17 bildirimi için).</returns>
    private async Task<IReadOnlyList<Guid>> CloseRequestsAsync(Guid listingId, DateTimeOffset now, Action<JobRequest> close, CancellationToken cancellationToken)
    {
        var list = await requests.ListForListingAsync(listingId, cancellationToken);
        RequestExpiry.Apply(list, now);
        var pending = list.Where(request => request.Status == JobRequestStatus.Pending).ToList();
        foreach (var request in pending)
        {
            close(request);
        }

        return pending.Select(request => request.DriverId).ToList();
    }

    private async Task<ListingDraft> DraftOfAsync(CreateListingInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input.Pickup);
        ArgumentNullException.ThrowIfNull(input.Delivery);
        ArgumentNullException.ThrowIfNull(input.Cargo);
        var (pickupDistrict, pickupPoint) = Locate(input.Pickup.DistrictId, input.Pickup.Pin, "Yükleme");
        var (deliveryDistrict, deliveryPoint) = Locate(input.Delivery.DistrictId, input.Delivery.Pin, "Teslim");
        var route = await routes.MeasureAsync(pickupPoint, deliveryPoint, cancellationToken);
        var cargo = input.Cargo;
        return new ListingDraft(
            Stop(pickupDistrict, pickupPoint, input.Pickup),
            Stop(deliveryDistrict, deliveryPoint, input.Delivery),
            cargo.CargoType,
            cargo.WeightTons,
            cargo.PalletCount,
            cargo.RequiredTrailer,
            cargo.AdrClass,
            input.Freight,
            route.RoadKm);
    }

    /// <summary>Yerler ve mesafe ilandan; tarihler, yük ve navlun yeni girdiden.</summary>
    private static ListingDraft RevisedDraft(Listing listing, ReviseListingInput input) =>
        new(
            new ListingStop(listing.PickupProvince, listing.PickupDistrict, listing.PickupRegion, listing.PickupAddress,
                listing.PickupPoint, input.PickupFrom, input.PickupTo),
            new ListingStop(listing.DeliveryProvince, listing.DeliveryDistrict, listing.DeliveryRegion, listing.DeliveryAddress,
                listing.DeliveryPoint, input.DeliveryFrom, input.DeliveryTo),
            input.Cargo.CargoType,
            input.Cargo.WeightTons,
            input.Cargo.PalletCount,
            input.Cargo.RequiredTrailer,
            input.Cargo.AdrClass,
            input.Freight,
            listing.DistanceKm);

    /// <summary>Navlun önerilen aralığın altındaysa ekranda hatırlatılır (UC-02 6a).</summary>
    private PublishResult ResultOf(Listing listing)
    {
        var price = Suggest(listing.DistanceKm, listing.RequiredTrailer, listing.AdrClass is not null);
        return new PublishResult(ToView(listing), price.IsBelow(listing.Freight));
    }

    private async Task<User> LoadShipperAsync(Guid shipperId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(shipperId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        return user.Role == UserRole.Shipper
            ? user
            : throw new AppException(AppErrorCode.Forbidden, "İlanları yalnızca işverenler oluşturur.");
    }

    /// <summary>İlçeyi bulur; iğne verildiyse ilçe merkezine yakın olduğunu denetler.</summary>
    private (District District, Point Point) Locate(int districtId, PinInput? pin, string label)
    {
        var district = places.FindDistrict(districtId)
            ?? throw new AppException(AppErrorCode.Validation, $"{label} ilçesi bulunamadı.");
        var center = Geo.At(district.Latitude, district.Longitude);
        if (pin is null)
        {
            return (district, center);
        }

        var point = Geo.At(pin.Latitude, pin.Longitude);
        var away = Geo.StraightKm(center, point);
        if (away > MaxPinDistanceKm)
        {
            throw new AppException(
                AppErrorCode.Validation,
                $"{label} noktası {district.Name} merkezine {away:0} km uzakta; ilçeyi değiştir ya da iğneyi yaklaştır.");
        }

        return (district, point);
    }

    private static ListingStop Stop(District district, Point point, StopInput input) =>
        new(district.ProvinceName, district.Name, district.Region, input.Address ?? string.Empty, point, input.From, input.To);

    private decimal RateFor(TrailerType trailer) =>
        pricing.RatePerKm.TryGetValue(trailer, out var rate)
            ? rate
            : throw new AppException(AppErrorCode.Validation, "Dorse tipi geçersiz.");

    private PriceRange Suggest(decimal roadKm, TrailerType trailer, bool adr) =>
        FreightPricing.Suggest(roadKm, RateFor(trailer), pricing.Spread, pricing.AdrSurcharge, adr, pricing.MinimumFreight);

    private ListingView ToView(Listing listing)
    {
        var split = FreightPricing.Split(listing.Freight, pricing.PlatformFeeRate);
        return new ListingView(
            listing.Id,
            listing.Status,
            new StopView(listing.PickupProvince, listing.PickupDistrict, listing.PickupRegion, listing.PickupAddress,
                listing.PickupPoint.Y, listing.PickupPoint.X, listing.PickupFrom, listing.PickupTo),
            new StopView(listing.DeliveryProvince, listing.DeliveryDistrict, listing.DeliveryRegion, listing.DeliveryAddress,
                listing.DeliveryPoint.Y, listing.DeliveryPoint.X, listing.DeliveryFrom, listing.DeliveryTo),
            listing.CargoType,
            listing.WeightTons,
            listing.PalletCount,
            listing.RequiredTrailer,
            listing.AdrClass,
            listing.DistanceKm,
            listing.Freight,
            split.PlatformFee,
            split.DriverPayout,
            listing.CreatedAt,
            listing.RevisedAt,
            listing.CancelReason);
    }
}
