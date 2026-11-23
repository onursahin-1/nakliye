using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using NetTopologySuite.Geometries;

namespace Nakliye.Application.Market;

/// <summary>Sonuçların sırası (UC-03 adım 4).</summary>
public enum MarketSort
{
    /// <summary>Yükleme yeri başlangıca en yakın olan önce.</summary>
    Nearest = 0,

    /// <summary>Şoföre geçecek tutarı en yüksek olan önce.</summary>
    Payout = 1,

    /// <summary>Km başı şoföre geçecek tutarı en yüksek olan önce.</summary>
    PerKm = 2,

    /// <summary>Yüklemesi en erken başlayan önce.</summary>
    Earliest = 3,

    /// <summary>İşvereni en yüksek puanlı olan önce (UC-06); puanı olmayanlar sonda.</summary>
    ShipperRating = 4,
}

/// <summary>
/// UC-03 arama kriterleri. Başlangıç konumdan ya da seçilen ilçenin merkezinden gelir.
/// Varış isteğe bağlıdır: ya bir noktanın çevresi ya da bütün il.
/// </summary>
public sealed record MarketSearchInput(
    double OriginLatitude,
    double OriginLongitude,
    int RadiusKm,
    double? DestinationLatitude,
    double? DestinationLongitude,
    int? DestinationRadiusKm,
    string? DestinationProvince,
    DateTimeOffset From,
    DateTimeOffset Until,
    bool MatchOnly,
    MarketSort Sort);

/// <summary>Veritabanı sorgusu için kriterler; yükleme aralığı [From, Until] ile kesişen yayındaki ilanlar.</summary>
public sealed record MarketCriteria(
    Point Origin,
    double RadiusKm,
    Point? Destination,
    double? DestinationRadiusKm,
    string? DestinationProvince,
    DateTimeOffset From,
    DateTimeOffset Until,
    DateTimeOffset Now,
    int Limit);

/// <summary>Bulunan ilan ve yükleme yerinin başlangıca kuş uçuşu uzaklığı.</summary>
public sealed record MarketHit(Listing Listing, double DistanceToPickupKm);

/// <summary>
/// Şoförün gördüğü uç. Açık adres eşleşmeden önce gösterilmez; konum da yaklaşık 1 km'ye yuvarlanır.
/// </summary>
public sealed record MarketStop(
    string Province,
    string District,
    Region Region,
    double Latitude,
    double Longitude,
    DateTimeOffset From,
    DateTimeOffset To);

public sealed record MarketListingView(
    Guid Id,
    MarketStop Pickup,
    MarketStop Delivery,
    CargoType CargoType,
    decimal WeightTons,
    int? PalletCount,
    TrailerType RequiredTrailer,
    AdrClass? AdrClass,
    decimal DistanceKm,
    decimal Freight,
    decimal PlatformFee,
    decimal DriverPayout,
    decimal PayoutPerKm,
    double DistanceToPickupKm,
    string CompanyName,
    bool Fits,
    IReadOnlyList<FitRule> Unmet,
    DateTimeOffset CreatedAt,
    double? ShipperRating,
    int ShipperRatingCount,
    Guid ShipperId);

/// <summary>
/// Arama sonucu. <see cref="ProfileReady"/> yanlışsa şoför henüz aracını ve tercihlerini kaydetmemiştir;
/// "tercihlerime uygun" listesi boş döner. <see cref="HiddenCount"/>: filtre yüzünden gizlenen ilan sayısı.
/// </summary>
public sealed record MarketPage(bool ProfileReady, IReadOnlyList<MarketListingView> Items, int HiddenCount);

/// <summary>Şoförün kendi bilgileri; "Neden sana uygun" satırları telefonda bunlarla yazılır.</summary>
public sealed record DriverFitView(
    TrailerType Trailer,
    decimal CapacityTons,
    IReadOnlyCollection<CargoType> CargoTypes,
    IReadOnlyCollection<AdrClass> AdrClasses,
    bool AdrDocumentValid,
    IReadOnlyCollection<Region> Regions,
    int MaxDistanceKm);

public sealed record MarketDetailView(
    MarketListingView Listing,
    int MinTransitHours,
    decimal PlatformFeeRate,
    IReadOnlyList<FitCheck> Checks,
    DriverFitView? Driver,
    IReadOnlyList<MarketListingView> ReturnLoads);
