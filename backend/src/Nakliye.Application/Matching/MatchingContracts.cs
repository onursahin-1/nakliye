using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;

namespace Nakliye.Application.Matching;

/// <summary>İlanın güzergah özeti; açık adres içermez.</summary>
public sealed record RouteSummary(
    string PickupProvince,
    string PickupDistrict,
    DateTimeOffset PickupFrom,
    DateTimeOffset PickupTo,
    string DeliveryProvince,
    string DeliveryDistrict,
    DateTimeOffset DeliveryFrom,
    DateTimeOffset DeliveryTo,
    decimal DistanceKm);

/// <summary>Şoförün "Taleplerim" listesindeki talep. Kabul edildiyse <see cref="JobId"/> doludur.</summary>
public sealed record MyRequestView(
    Guid Id,
    Guid ListingId,
    JobRequestStatus Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset ExpiresAt,
    RouteSummary Route,
    CargoType CargoType,
    decimal WeightTons,
    decimal DriverPayout,
    string CompanyName,
    Guid? JobId);

/// <summary>İşverenin ilan detayında gördüğü talep. Şoförün telefonu eşleşmeden önce gösterilmez (NFR-03).</summary>
public sealed record ListingRequestView(
    Guid Id,
    Guid DriverId,
    JobRequestStatus Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset ExpiresAt,
    string DriverName,
    TrailerType? Trailer,
    decimal? CapacityTons);

/// <summary>Eşleşmeden sonra açılan iletişim bilgisi (UC-04 adım 6).</summary>
public sealed record PartyView(Guid Id, string Name, string? ContactName, string Phone);

public sealed record VehicleView(string Plate, TrailerType Trailer, decimal CapacityTons);

/// <summary>Eşleşmeden sonra iki tarafın gördüğü uç: açık adres ve tam konum dahil.</summary>
public sealed record JobStopView(
    string Province,
    string District,
    string Address,
    double Latitude,
    double Longitude,
    DateTimeOffset From,
    DateTimeOffset To);

/// <summary>Eşleşmiş iş. Yalnızca işin şoförü ve işvereni görebilir (R2).</summary>
public sealed record JobView(
    Guid Id,
    Guid ListingId,
    JobStatus Status,
    DateTimeOffset StatusChangedAt,
    JobStopView Pickup,
    JobStopView Delivery,
    CargoType CargoType,
    decimal WeightTons,
    int? PalletCount,
    TrailerType RequiredTrailer,
    AdrClass? AdrClass,
    decimal DistanceKm,
    decimal Freight,
    decimal PlatformFee,
    decimal DriverPayout,
    PartyView Shipper,
    PartyView Driver,
    VehicleView? Vehicle,
    IReadOnlyList<JobEventView> Events,
    DateTimeOffset? AutoConfirmAt);

/// <summary>UC-12 durum geçmişindeki bir adım. Fotoğraf varsa ayrı uç noktadan, yalnızca işin taraflarına açılır.</summary>
public sealed record JobEventView(Guid Id, JobStatus Status, DateTimeOffset At, string Actor, bool HasPhoto, string? Note);
