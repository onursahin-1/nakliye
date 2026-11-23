namespace Nakliye.Domain.Freight;

/// <summary>ADR tehlikeli madde sınıfları. Sayısal değer, ADR sınıf numarasının kendisidir.</summary>
#pragma warning disable CA1008 // ADR sınıfları 1'den başlar; 0 anlamlı bir değer değildir.
public enum AdrClass
{
    Explosives = 1,
    Gases = 2,
    FlammableLiquids = 3,
    FlammableSolids = 4,
    Oxidizers = 5,
    Toxic = 6,
    Radioactive = 7,
    Corrosives = 8,
    Miscellaneous = 9,
}
#pragma warning restore CA1008

/// <summary>Yük türleri (şoför tercihleri ve ilanlar).</summary>
public enum CargoType
{
    GeneralPallet = 0,
    DryFood = 1,
    ColdChain = 2,
    Fragile = 3,
    HighValue = 4,
    Oversize = 5,

    /// <summary>Dökme sıvı (tanker ile; ör. akaryakıt, kimyasal, gıda yağı).</summary>
    LiquidBulk = 6,
}

/// <summary>Dorse tipleri.</summary>
public enum TrailerType
{
    Curtainsider = 0,
    BoxTrailer = 1,
    Reefer = 2,
    Tanker = 3,
    Flatbed = 4,
    Lowbed = 5,
}

/// <summary>Türkiye'nin coğrafi bölgeleri (şoförün çalıştığı bölgeler).</summary>
public enum Region
{
    Marmara = 0,
    Aegean = 1,
    Mediterranean = 2,
    CentralAnatolia = 3,
    BlackSea = 4,
    EasternAnatolia = 5,
    SoutheasternAnatolia = 6,
}

/// <summary>
/// Hangi dorse hangi yükü taşıyabilir (UC-01 alternatif akış 5a). Şoför tercihleri ve ilan eşleştirmesi
/// aynı tabloyu kullanır; mobil ekran da bu tabloyu API'den alır.
/// </summary>
public static class TrailerCompatibility
{
    // Dizi olarak yazılır: koleksiyon ifadesi derleyicinin ad alanı dışında yardımcı tip üretmesine yol açıyor.
    private static readonly CargoType[] Enclosed = new[] { CargoType.GeneralPallet, CargoType.DryFood, CargoType.Fragile, CargoType.HighValue };

    private static readonly Dictionary<TrailerType, CargoType[]> Table = new()
    {
        [TrailerType.Curtainsider] = Enclosed,
        [TrailerType.BoxTrailer] = Enclosed,
        [TrailerType.Reefer] = Enclosed.Append(CargoType.ColdChain).ToArray(),
        [TrailerType.Tanker] = new[] { CargoType.LiquidBulk },
        [TrailerType.Flatbed] = new[] { CargoType.GeneralPallet, CargoType.Oversize },
        [TrailerType.Lowbed] = new[] { CargoType.Oversize },
    };

    public static IReadOnlyList<CargoType> CargoFor(TrailerType trailer) => Table[trailer];

    public static bool CanCarry(TrailerType trailer, CargoType cargo) => Table[trailer].Contains(cargo);
}
