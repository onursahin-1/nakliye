using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;

namespace Nakliye.Application.Listings;

/// <summary>Fiyat önerisi ve platform payı ayarları (appsettings "Pricing"). Değerleri ürün sahibi günceller.</summary>
public sealed record PricingSettings(
    IReadOnlyDictionary<TrailerType, decimal> RatePerKm,
    decimal Spread,
    decimal AdrSurcharge,
    decimal MinimumFreight,
    decimal PlatformFeeRate);

/// <summary>Haritada ince ayarlanmış konum; verilmezse ilçe merkezi kullanılır.</summary>
public sealed record PinInput(double Latitude, double Longitude);

public sealed record StopInput(int DistrictId, string Address, PinInput? Pin, DateTimeOffset From, DateTimeOffset To);

public sealed record CargoInput(CargoType CargoType, decimal WeightTons, int? PalletCount, TrailerType RequiredTrailer, AdrClass? AdrClass);

public sealed record CreateListingInput(StopInput Pickup, StopInput Delivery, CargoInput Cargo, decimal Freight);

/// <summary>Formun güzergah ve navlun adımları için hesap: mesafe, önerilen aralık, pay.</summary>
public sealed record QuoteInput(
    int PickupDistrictId,
    PinInput? PickupPin,
    int DeliveryDistrictId,
    PinInput? DeliveryPin,
    TrailerType? Trailer,
    bool Adr,
    decimal? Freight);

public sealed record PriceView(decimal Low, decimal High, decimal RatePerKm);

public sealed record QuoteView(
    decimal StraightKm,
    decimal RoadKm,
    string DistanceMethod,
    int MinTransitHours,
    PriceView? Price,
    decimal PlatformFeeRate,
    FreightSplit? Split,
    bool BelowSuggested);

public sealed record StopView(
    string Province,
    string District,
    Region Region,
    string Address,
    double Latitude,
    double Longitude,
    DateTimeOffset From,
    DateTimeOffset To);

public sealed record ListingView(
    Guid Id,
    ListingStatus Status,
    StopView Pickup,
    StopView Delivery,
    CargoType CargoType,
    decimal WeightTons,
    int? PalletCount,
    TrailerType RequiredTrailer,
    AdrClass? AdrClass,
    decimal DistanceKm,
    decimal Freight,
    decimal PlatformFee,
    decimal DriverPayout,
    DateTimeOffset CreatedAt,
    DateTimeOffset? RevisedAt,
    string? CancelReason);

/// <summary>Yayınlama sonucu; navlun önerilen aralığın altındaysa ekranda hatırlatılır (6a).</summary>
public sealed record PublishResult(ListingView Listing, bool BelowSuggested);

/// <summary>
/// UC-09 adım 3: işveren tarihleri, navlunu ve yük bilgisini değiştirir. Yükleme ve teslim yeri değişmez;
/// yer değişecekse ilan iptal edilip yenisi verilir.
/// </summary>
public sealed record ReviseListingInput(
    DateTimeOffset PickupFrom,
    DateTimeOffset PickupTo,
    DateTimeOffset DeliveryFrom,
    DateTimeOffset DeliveryTo,
    CargoInput Cargo,
    decimal Freight);
