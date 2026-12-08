using Nakliye.Domain.Common;

namespace Nakliye.Domain.Freight;

/// <summary>Önerilen navlun aralığı (UC-02 adım 5). En düşük ve en yüksek 10 TL'ye yuvarlanır.</summary>
public sealed record PriceRange(decimal Low, decimal Base, decimal High)
{
    public bool IsBelow(decimal freight) => freight < Low;
}

/// <summary>Navlunun platform payı ve şoföre geçecek kısmı (UC-02 adım 7).</summary>
public sealed record FreightSplit(decimal Freight, decimal PlatformFeeRate, decimal PlatformFee, decimal DriverPayout);

/// <summary>
/// Fiyat önerisi ve platform payı. Km başı ücretler ve oranlar ayar dosyasından gelir;
/// hesap burada olduğu için birim testleriyle doğrulanır.
/// </summary>
public static class FreightPricing
{
    public const decimal MaxPlatformFeeRate = 0.10m;

    /// <summary>Taban = max(en düşük navlun, mesafe × km ücreti × (ADR ise 1 + ek)); aralık taban ± yayılım.</summary>
    public static PriceRange Suggest(decimal distanceKm, decimal ratePerKm, decimal spread, decimal adrSurcharge, bool adr, decimal minimumFreight)
    {
        Guard.Positive(distanceKm, "Mesafe");
        Guard.Positive(ratePerKm, "Km başı ücret");
        Guard.Against(spread is < 0 or >= 1, "Fiyat aralığı oranı 0 ile 1 arasında olmalı.");
        Guard.Against(adrSurcharge < 0, "ADR ek ücreti negatif olamaz.");

        var factor = adr ? 1 + adrSurcharge : 1;
        var basePrice = Math.Max(minimumFreight, distanceKm * ratePerKm * factor);
        return new PriceRange(RoundTen(basePrice * (1 - spread)), RoundTen(basePrice), RoundTen(basePrice * (1 + spread)));
    }

    /// <summary>Platform payı iş eşleşince alınır (<see cref="Jobs.Job.Match"/> ile aynı yuvarlama).</summary>
    public static FreightSplit Split(decimal freight, decimal platformFeeRate)
    {
        Guard.Positive(freight, "Navlun");
        Guard.Against(platformFeeRate is < 0 or > MaxPlatformFeeRate, $"Platform payı oranı 0 ile {MaxPlatformFeeRate:P0} arasında olmalı.");
        var fee = decimal.Round(freight * platformFeeRate, 2, MidpointRounding.AwayFromZero);
        return new FreightSplit(freight, platformFeeRate, fee, freight - fee);
    }

    private static decimal RoundTen(decimal value) => decimal.Round(value / 10, 0, MidpointRounding.AwayFromZero) * 10;
}
