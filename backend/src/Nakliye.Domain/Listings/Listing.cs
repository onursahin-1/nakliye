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

/// <summary>İlanın bir ucu (yükleme ya da teslim): il, ilçe, bölge, açık adres, konum ve zaman aralığı.</summary>
public sealed record ListingStop(
    string Province,
    string District,
    Region Region,
    string Address,
    Point Point,
    DateTimeOffset From,
    DateTimeOffset To);

/// <summary>İşverenin ilan formunda girdiği bilgiler (UC-02). Mesafe sunucuda hesaplanır.</summary>
public sealed record ListingDraft(
    ListingStop Pickup,
    ListingStop Delivery,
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

    /// <summary>Teslimin mümkün olup olmadığı hesaplanırken kullanılan ortalama hız (molalar dahil).</summary>
    public const int AverageSpeedKmh = 70;

    public const int MaxCancelReasonLength = 300;

    private const int MinAddressLength = 5;

    private Listing(Guid id, Guid shipperId, ListingDraft draft, DateTimeOffset now)
        : base(id)
    {
        ShipperId = shipperId;
        Apply(draft);
        Status = ListingStatus.Published;
        CreatedAt = now;
    }

    private Listing()
    {
    }

    public Guid ShipperId { get; private set; }

    public string PickupProvince { get; private set; } = string.Empty;

    public string PickupDistrict { get; private set; } = string.Empty;

    /// <summary>Şoförün çalıştığı bölgelerle eşleştirme için (UC-01, UC-03).</summary>
    public Region PickupRegion { get; private set; }

    public string PickupAddress { get; private set; } = string.Empty;

    public Point PickupPoint { get; private set; } = null!;

    public DateTimeOffset PickupFrom { get; private set; }

    public DateTimeOffset PickupTo { get; private set; }

    public string DeliveryProvince { get; private set; } = string.Empty;

    public string DeliveryDistrict { get; private set; } = string.Empty;

    public Region DeliveryRegion { get; private set; }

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

    /// <summary>UC-09: ilan yayındayken en son düzenlendiği an; hiç düzenlenmediyse boş.</summary>
    public DateTimeOffset? RevisedAt { get; private set; }

    /// <summary>UC-09 2a: işverenin iptal gerekçesi; talep etmiş şoförlere gösterilir.</summary>
    public string? CancelReason { get; private set; }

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

    /// <summary>UC-09 adım 3–5: yayındaki ilan UC-02'deki kurallarla yeniden doğrulanıp güncellenir.</summary>
    public void Revise(ListingDraft draft, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(draft);
        Guard.InState(Status, ListingStatus.Published, "düzenleme");
        ValidatePlaces(draft);
        ValidateTimes(draft, now);
        ValidateCargo(draft);
        Apply(draft);
        RevisedAt = now;
    }

    /// <summary>Eşleşmeden önce iptal (ör. hesap silinirken yayındaki ilanlar).</summary>
    public void Cancel()
    {
        Guard.InState(Status, ListingStatus.Published, "iptal");
        Status = ListingStatus.Cancelled;
    }

    /// <summary>UC-09 2a: işveren gerekçesiyle iptal eder.</summary>
    public void Cancel(string reason)
    {
        var text = Guard.NotBlank(reason, "İptal gerekçesi", MaxCancelReasonLength);
        Cancel();
        CancelReason = text;
    }

    public void Expire()
    {
        Guard.InState(Status, ListingStatus.Published, "süre sonu");
        Status = ListingStatus.Expired;
    }

    /// <summary>UC-04 2a: iki ilanın yüklemenin başından teslimin sonuna kadar olan zamanları çakışıyor mu?</summary>
    public bool OverlapsWith(Listing other)
    {
        ArgumentNullException.ThrowIfNull(other);
        return PickupFrom < other.DeliveryTo && other.PickupFrom < DeliveryTo;
    }

    /// <summary>Bu mesafe için yüklemenin başlangıcından teslime kadar gereken en kısa süre (tam saat).</summary>
    public static int MinTransitHours(decimal distanceKm) =>
        (int)Math.Ceiling(Guard.Positive(distanceKm, "Mesafe") / AverageSpeedKmh);

    private static void ValidatePlaces(ListingDraft draft)
    {
        Guard.Against(draft.Pickup is null || draft.Delivery is null, "Yükleme ve teslim yeri gerekli.");
        ValidateStop(draft.Pickup!, "Yükleme");
        ValidateStop(draft.Delivery!, "Teslim");
        Guard.Positive(draft.DistanceKm, "Mesafe");
    }

    private static void ValidateStop(ListingStop stop, string label)
    {
        Guard.NotBlank(stop.Province, $"{label} ili", 40);
        Guard.NotBlank(stop.District, $"{label} ilçesi", 60);
        Guard.Against(!Enum.IsDefined(stop.Region), $"{label} bölgesi geçersiz.");
        var address = Guard.NotBlank(stop.Address, $"{label} adresi", 300);
        Guard.Against(address.Length < MinAddressLength, $"{label} adresini biraz daha ayrıntılı yaz (sokak, numara, OSB).");
        Guard.Against(stop.Point is null, $"{label} konumu gerekli.");
        Guard.Against(stop.Point!.SRID != Geo.Wgs84, "Konumlar WGS 84 (SRID 4326) olmalı.");
    }

    /// <summary>UC-02 alternatif akış 3a: aralıklar tutarlı ve teslim mesafeye göre mümkün olmalı.</summary>
    private static void ValidateTimes(ListingDraft draft, DateTimeOffset now)
    {
        var pickup = draft.Pickup;
        var delivery = draft.Delivery;
        Guard.Against(pickup.From >= pickup.To, "Yükleme zaman aralığı geçersiz.");
        Guard.Against(delivery.From >= delivery.To, "Teslim zaman aralığı geçersiz.");
        Guard.Against(pickup.To <= now, "Yükleme zamanı geçmişte olamaz.");
        Guard.Against(delivery.To <= pickup.From, "Teslim, yüklemeden önce bitemez.");

        var hours = MinTransitHours(draft.DistanceKm);
        var earliest = pickup.From.AddHours(hours);
        Guard.Against(
            delivery.To < earliest,
            $"{decimal.Round(draft.DistanceKm):0} km yol yaklaşık {hours} saat sürer: teslim en erken " +
            $"{TurkeyTime.Format(earliest)} olabilir. Teslim aralığını uzat ya da başka güne al.");
    }

    /// <summary>UC-02 alternatif akış 4a ve dorse–yük uyumu.</summary>
    private static void ValidateCargo(ListingDraft draft)
    {
        Guard.Against(!Enum.IsDefined(draft.CargoType), "Yük türü geçersiz.");
        Guard.Against(!Enum.IsDefined(draft.RequiredTrailer), "Dorse tipi geçersiz.");
        Guard.Against(draft.AdrClass is { } adr && !Enum.IsDefined(adr), "ADR sınıfı geçersiz.");
        Guard.Against(
            !TrailerCompatibility.CanCarry(draft.RequiredTrailer, draft.CargoType),
            "Seçilen dorse bu yük türünü taşıyamaz.");
        Guard.Positive(draft.WeightTons, "Ağırlık");
        Guard.Against(draft.WeightTons > MaxWeightTons, $"Ağırlık en fazla {MaxWeightTons} ton olabilir.");
        Guard.Against(draft.PalletCount is <= 0, "Palet sayısı pozitif olmalı.");
        Guard.Positive(draft.Freight, "Navlun");
    }

    private void Apply(ListingDraft draft)
    {
        PickupProvince = draft.Pickup.Province.Trim();
        PickupDistrict = draft.Pickup.District.Trim();
        PickupRegion = draft.Pickup.Region;
        PickupAddress = draft.Pickup.Address.Trim();
        PickupPoint = draft.Pickup.Point;
        PickupFrom = draft.Pickup.From.ToUniversalTime();
        PickupTo = draft.Pickup.To.ToUniversalTime();
        DeliveryProvince = draft.Delivery.Province.Trim();
        DeliveryDistrict = draft.Delivery.District.Trim();
        DeliveryRegion = draft.Delivery.Region;
        DeliveryAddress = draft.Delivery.Address.Trim();
        DeliveryPoint = draft.Delivery.Point;
        DeliveryFrom = draft.Delivery.From.ToUniversalTime();
        DeliveryTo = draft.Delivery.To.ToUniversalTime();
        CargoType = draft.CargoType;
        WeightTons = draft.WeightTons;
        PalletCount = draft.PalletCount;
        RequiredTrailer = draft.RequiredTrailer;
        AdrClass = draft.AdrClass;
        Freight = draft.Freight;
        DistanceKm = draft.DistanceKm;
    }
}
