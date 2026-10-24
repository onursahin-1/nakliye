using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using NetTopologySuite.Geometries;

namespace Nakliye.Domain.Listings;

public enum ListingStatus
{
    Published = 0,
    Matched = 1,
    Cancelled = 2,
    Expired = 3,
}

/// <summary>İşverenin ilan formunda girdiği bilgiler (UC-02).</summary>
public sealed record ListingDraft(
    string PickupAddress,
    Point PickupPoint,
    DateTimeOffset PickupFrom,
    DateTimeOffset PickupTo,
    string DeliveryAddress,
    Point DeliveryPoint,
    DateTimeOffset DeliveryFrom,
    DateTimeOffset DeliveryTo,
    CargoType CargoType,
    decimal WeightTons,
    int? PalletCount,
    TrailerType RequiredTrailer,
    AdrClass? AdrClass,
    decimal Freight,
    decimal DistanceKm);

/// <summary>Yük ilanı: A noktasından B noktasına taşınacak yük (UC-02, UC-03, UC-09).</summary>
public sealed class Listing : Entity
{
    public const decimal MaxWeightTons = 40m;

    private Listing(Guid id, Guid shipperId, ListingDraft draft, DateTimeOffset now)
        : base(id)
    {
        ShipperId = shipperId;
        PickupAddress = draft.PickupAddress.Trim();
        PickupPoint = draft.PickupPoint;
        PickupFrom = draft.PickupFrom;
        PickupTo = draft.PickupTo;
        DeliveryAddress = draft.DeliveryAddress.Trim();
        DeliveryPoint = draft.DeliveryPoint;
        DeliveryFrom = draft.DeliveryFrom;
        DeliveryTo = draft.DeliveryTo;
        CargoType = draft.CargoType;
        WeightTons = draft.WeightTons;
        PalletCount = draft.PalletCount;
        RequiredTrailer = draft.RequiredTrailer;
        AdrClass = draft.AdrClass;
        Freight = draft.Freight;
        DistanceKm = draft.DistanceKm;
        Status = ListingStatus.Published;
        CreatedAt = now;
    }

    private Listing()
    {
    }

    public Guid ShipperId { get; private set; }

    public string PickupAddress { get; private set; } = string.Empty;

    public Point PickupPoint { get; private set; } = null!;

    public DateTimeOffset PickupFrom { get; private set; }

    public DateTimeOffset PickupTo { get; private set; }

    public string DeliveryAddress { get; private set; } = string.Empty;

    public Point DeliveryPoint { get; private set; } = null!;

    public DateTimeOffset DeliveryFrom { get; private set; }

    public DateTimeOffset DeliveryTo { get; private set; }

    public CargoType CargoType { get; private set; }

    public decimal WeightTons { get; private set; }

    public int? PalletCount { get; private set; }

    public TrailerType RequiredTrailer { get; private set; }

    /// <summary>Boşsa yük tehlikeli madde değildir.</summary>
    public AdrClass? AdrClass { get; private set; }

    /// <summary>İşverenin teklif ettiği toplam navlun (TL).</summary>
    public decimal Freight { get; private set; }

    public decimal DistanceKm { get; private set; }

    public ListingStatus Status { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>UC-02: ilanı doğrular ve yayınlar.</summary>
    public static Listing Publish(Guid shipperId, ListingDraft draft, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(draft);
        ValidatePlaces(draft);
        ValidateTimes(draft, now);
        ValidateCargo(draft);
        return new Listing(Guid.NewGuid(), Guard.NotEmpty(shipperId, "İşveren"), draft, now);
    }

    /// <summary>UC-04: işveren bir şoförü onayladığında ilan diğer şoförlere kapanır.</summary>
    public void MarkMatched()
    {
        Guard.InState(Status, ListingStatus.Published, "eşleştirme");
        Status = ListingStatus.Matched;
    }

    /// <summary>UC-09: eşleşmeden önce iptal.</summary>
    public void Cancel()
    {
        Guard.InState(Status, ListingStatus.Published, "iptal");
        Status = ListingStatus.Cancelled;
    }

    public void Expire()
    {
        Guard.InState(Status, ListingStatus.Published, "süre sonu");
        Status = ListingStatus.Expired;
    }

    private static void ValidatePlaces(ListingDraft draft)
    {
        Guard.NotBlank(draft.PickupAddress, "Yükleme adresi", 300);
        Guard.NotBlank(draft.DeliveryAddress, "Teslim adresi", 300);
        Guard.Against(draft.PickupPoint is null || draft.DeliveryPoint is null, "Yükleme ve teslim konumu gerekli.");
        Guard.Against(draft.PickupPoint!.SRID != Geo.Wgs84 || draft.DeliveryPoint!.SRID != Geo.Wgs84, "Konumlar WGS 84 (SRID 4326) olmalı.");
        Guard.Positive(draft.DistanceKm, "Mesafe");
    }

    /// <summary>UC-02 alternatif akış 3a.</summary>
    private static void ValidateTimes(ListingDraft draft, DateTimeOffset now)
    {
        Guard.Against(draft.PickupFrom >= draft.PickupTo, "Yükleme zaman aralığı geçersiz.");
        Guard.Against(draft.DeliveryFrom >= draft.DeliveryTo, "Teslim zaman aralığı geçersiz.");
        Guard.Against(draft.PickupTo <= now, "Yükleme zamanı geçmişte olamaz.");
        Guard.Against(draft.DeliveryTo <= draft.PickupFrom, "Teslim, yüklemeden önce bitemez.");
    }

    /// <summary>UC-02 alternatif akış 4a.</summary>
    private static void ValidateCargo(ListingDraft draft)
    {
        Guard.Positive(draft.WeightTons, "Ağırlık");
        Guard.Against(draft.WeightTons > MaxWeightTons, $"Ağırlık en fazla {MaxWeightTons} ton olabilir.");
        Guard.Against(draft.PalletCount is <= 0, "Palet sayısı pozitif olmalı.");
        Guard.Positive(draft.Freight, "Navlun");
    }
}
