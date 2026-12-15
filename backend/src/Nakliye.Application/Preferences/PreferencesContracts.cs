using Nakliye.Domain.Freight;

namespace Nakliye.Application.Preferences;

public sealed record VehicleInput(string Plate, TrailerType TrailerType, decimal CapacityTons);

public sealed record PreferencesInput(
    VehicleInput Vehicle,
    IReadOnlyList<AdrClass> AdrClasses,
    IReadOnlyList<CargoType> CargoTypes,
    IReadOnlyList<Region> Regions,
    int MaxDistanceKm);

public sealed record VehicleView(string Plate, TrailerType TrailerType, decimal CapacityTons);

/// <summary>ADR belgesinin durumu: tercihlerde ADR sınıflarının açılıp açılamayacağını belirler (UC-01 4a).</summary>
public enum AdrDocumentState
{
    /// <summary>Yüklenmemiş.</summary>
    None = 0,

    /// <summary>Yönetici incelemesinde.</summary>
    Pending = 1,

    /// <summary>Onaylı ve süresi geçmemiş: sınıflar açılabilir.</summary>
    Valid = 2,

    Rejected = 3,

    /// <summary>Onaylıydı ama süresi doldu.</summary>
    Expired = 4,
}

public sealed record AdrDocumentInfo(AdrDocumentState State, DateOnly? ValidUntil);

/// <summary>Bir dorsenin taşıyabileceği yükler (mobil ekran uyumsuz seçenekleri kapatır).</summary>
public sealed record TrailerCargo(TrailerType TrailerType, IReadOnlyList<CargoType> CargoTypes);

/// <param name="Vehicle">Henüz kaydedilmediyse boş; tercihler araçla birlikte ilk kez kaydedilir.</param>
public sealed record PreferencesView(
    VehicleView? Vehicle,
    IReadOnlyList<AdrClass> AdrClasses,
    IReadOnlyList<CargoType> CargoTypes,
    IReadOnlyList<Region> Regions,
    int MaxDistanceKm,
    AdrDocumentInfo AdrDocument,
    IReadOnlyList<TrailerCargo> Compatibility);

/// <summary>UC-01: kaydetmeden önce bu tercihlere uyan, yayındaki ilan sayısı.</summary>
public sealed record PreferencesPreview(int MatchingListings);
