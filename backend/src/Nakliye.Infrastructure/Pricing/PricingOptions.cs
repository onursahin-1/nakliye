using Nakliye.Application.Listings;
using Nakliye.Domain.Freight;

namespace Nakliye.Infrastructure.Pricing;

/// <summary>
/// appsettings "Pricing": dorse tipine göre km başı ücret (TL), önerilen aralığın genişliği, ADR ek ücreti,
/// en düşük navlun ve platform payı. Değerler örnektir; ürün sahibi piyasaya göre günceller.
/// </summary>
public sealed class PricingOptions
{
    public const string SectionName = "Pricing";

    public Dictionary<TrailerType, decimal> RatePerKm { get; init; } = new()
    {
        [TrailerType.Curtainsider] = 45m,
        [TrailerType.BoxTrailer] = 47m,
        [TrailerType.Reefer] = 55m,
        [TrailerType.Tanker] = 58m,
        [TrailerType.Flatbed] = 48m,
        [TrailerType.Lowbed] = 70m,
    };

    public decimal Spread { get; init; } = 0.15m;

    public decimal AdrSurcharge { get; init; } = 0.15m;

    public decimal MinimumFreight { get; init; } = 3000m;

    public decimal PlatformFeeRate { get; init; } = 0.03m;

    public PricingSettings ToSettings()
    {
        foreach (var trailer in Enum.GetValues<TrailerType>())
        {
            if (!RatePerKm.TryGetValue(trailer, out var rate) || rate <= 0)
            {
                throw new InvalidOperationException($"Pricing:RatePerKm:{trailer} ayarı eksik veya sıfır.");
            }
        }

        if (PlatformFeeRate is < 0 or > FreightPricing.MaxPlatformFeeRate || Spread is < 0 or >= 1 || AdrSurcharge < 0 || MinimumFreight < 0)
        {
            throw new InvalidOperationException("Pricing ayarları geçersiz (platform payı 0–%10, aralık 0–1).");
        }

        return new PricingSettings(RatePerKm, Spread, AdrSurcharge, MinimumFreight, PlatformFeeRate);
    }
}
