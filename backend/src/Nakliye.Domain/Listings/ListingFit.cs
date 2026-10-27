using Nakliye.Domain.Freight;

namespace Nakliye.Domain.Listings;

/// <summary>Bir ilanın şoföre uyması için bakılan kurallar (UC-03, FR-04).</summary>
public enum FitRule
{
    /// <summary>İlanın istediği dorse, şoförün aracındakiyle aynı.</summary>
    Trailer = 0,

    /// <summary>Yükün ağırlığı aracın kapasitesini aşmıyor.</summary>
    Capacity = 1,

    /// <summary>Yük türü şoförün tercihlerinde var.</summary>
    CargoType = 2,

    /// <summary>Yükleme ve teslim bölgesi şoförün çalıştığı bölgelerde.</summary>
    Regions = 3,

    /// <summary>Taşıma mesafesi şoförün en fazla mesafesini aşmıyor.</summary>
    Distance = 4,

    /// <summary>ADR'li yükte sınıf tercihlerde var ve ADR belgesi geçerli.</summary>
    Adr = 5,
}

/// <summary>Şoförün aracı ve yük tercihleri (UC-01); ilanlarla karşılaştırılır.</summary>
public sealed record DriverFit(
    TrailerType Trailer,
    decimal CapacityTons,
    IReadOnlyCollection<CargoType> CargoTypes,
    IReadOnlyCollection<AdrClass> AdrClasses,
    bool AdrDocumentValid,
    IReadOnlyCollection<Region> Regions,
    int MaxDistanceKm);

public sealed record FitCheck(FitRule Rule, bool Ok);

/// <summary>UC-03: "Tercihlerime uygun" filtresi ve ilan detayındaki "Neden sana uygun" listesi.</summary>
public static class ListingFit
{
    /// <summary>Her kuralın sonucu; ADR kuralı yalnızca tehlikeli maddeli ilanlarda bakılır.</summary>
    public static IReadOnlyList<FitCheck> Check(Listing listing, DriverFit driver)
    {
        ArgumentNullException.ThrowIfNull(listing);
        ArgumentNullException.ThrowIfNull(driver);
        var checks = new List<FitCheck>
        {
            new(FitRule.Trailer, listing.RequiredTrailer == driver.Trailer),
            new(FitRule.Capacity, listing.WeightTons <= driver.CapacityTons),
            new(FitRule.CargoType, driver.CargoTypes.Contains(listing.CargoType)),
            new(FitRule.Regions, driver.Regions.Contains(listing.PickupRegion) && driver.Regions.Contains(listing.DeliveryRegion)),
            new(FitRule.Distance, listing.DistanceKm <= driver.MaxDistanceKm),
        };
        if (listing.AdrClass is { } adr)
        {
            checks.Add(new FitCheck(FitRule.Adr, driver.AdrDocumentValid && driver.AdrClasses.Contains(adr)));
        }

        return checks;
    }

    public static IReadOnlyList<FitRule> Unmet(Listing listing, DriverFit driver) =>
        Check(listing, driver).Where(check => !check.Ok).Select(check => check.Rule).ToList();
}
