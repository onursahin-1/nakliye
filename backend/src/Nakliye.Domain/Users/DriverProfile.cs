using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;

namespace Nakliye.Domain.Users;

/// <summary>
/// Şoförün yük tercihleri (UC-01, FR-04). Küçük ve sabit listeler PostgreSQL dizi alanlarında tutulur.
/// "ADR sınıfı açmak için onaylı ADR belgesi gerekir" kuralı belgelere baktığı için Application katmanındadır.
/// </summary>
public sealed class DriverProfile
{
    public const int MaxDistanceLimitKm = 3_000;

    private DriverProfile(Guid userId)
    {
        UserId = userId;
    }

    private DriverProfile()
    {
    }

    public Guid UserId { get; private set; }

    public List<AdrClass> AdrClasses { get; private set; } = [];

    public List<CargoType> CargoTypes { get; private set; } = [];

    public List<Region> Regions { get; private set; } = [];

    /// <summary>Tek seferde gidilecek en uzun mesafe.</summary>
    public int MaxDistanceKm { get; private set; } = MaxDistanceLimitKm;

    public static DriverProfile CreateFor(Guid driverId) => new(Guard.NotEmpty(driverId, "Şoför"));

    /// <summary>
    /// UC-01 adım 3–7. Yük türleri aracın dorsesiyle uyumlu olmalı (5a). ADR sınıfı açmak için onaylı ADR belgesi
    /// gerektiği kuralı belgelere baktığı için Application katmanındadır (4a).
    /// </summary>
    public void UpdatePreferences(
        TrailerType trailer,
        IEnumerable<AdrClass> adrClasses,
        IEnumerable<CargoType> cargoTypes,
        IEnumerable<Region> regions,
        int maxDistanceKm)
    {
        ArgumentNullException.ThrowIfNull(adrClasses);
        ArgumentNullException.ThrowIfNull(cargoTypes);
        ArgumentNullException.ThrowIfNull(regions);

        var regionList = regions.Distinct().Order().ToList();
        var cargoList = cargoTypes.Distinct().Order().ToList();
        var adrList = adrClasses.Distinct().Order().ToList();
        Guard.Against(regionList.Count == 0, "En az bir çalışma bölgesi seçilmeli.");
        Guard.Against(cargoList.Count == 0, "En az bir yük türü seçilmeli.");
        Guard.Against(maxDistanceKm is < 1 or > MaxDistanceLimitKm, $"En fazla mesafe 1 ile {MaxDistanceLimitKm} km arasında olmalı.");
        Guard.Against(!regionList.All(Enum.IsDefined) || !cargoList.All(Enum.IsDefined) || !adrList.All(Enum.IsDefined), "Tercihlerde geçersiz değer var.");
        Guard.Against(cargoList.Any(cargo => !TrailerCompatibility.CanCarry(trailer, cargo)), "Seçilen yük türlerinden biri aracının dorsesiyle taşınamaz.");

        AdrClasses = adrList;
        CargoTypes = cargoList;
        Regions = regionList;
        MaxDistanceKm = maxDistanceKm;
    }
}
