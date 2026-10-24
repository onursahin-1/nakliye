namespace Nakliye.Domain.Common;

/// <summary>
/// Use case'lerdeki süre kuralları. Ekip kararı: 25 Ekim 2026.
/// Hangfire işleri ve alan kuralları bu değerleri kullanır; değiştirmek için ekip kararı gerekir.
/// </summary>
public static class Deadlines
{
    /// <summary>UC-04 4a: işveren şoför talebine bu süre içinde yanıt vermezse talep düşer.</summary>
    public static readonly TimeSpan DriverRequestResponse = TimeSpan.FromHours(2);

    /// <summary>UC-10 6a: şoför işveren teklifine bu süre içinde yanıt vermezse teklif düşer.</summary>
    public static readonly TimeSpan ShipperOfferResponse = TimeSpan.FromHours(2);

    /// <summary>UC-05 4b: işveren bu süre içinde yanıt vermezse teslim onaylanmış sayılır.</summary>
    public static readonly TimeSpan DeliveryAutoConfirm = TimeSpan.FromHours(48);

    /// <summary>UC-14 4a: karşı taraf itiraza bu süre içinde yanıt verir; sonra yönetici mevcut kanıtlarla karar verir.</summary>
    public static readonly TimeSpan DisputeResponse = TimeSpan.FromHours(48);

    /// <summary>UC-06 1a: iş tamamlandıktan sonra puan verme penceresi.</summary>
    public static readonly TimeSpan RatingWindow = TimeSpan.FromDays(7);

    /// <summary>UC-13 1a: iş tamamlandıktan bu süre sonra yazışma salt okunur olur.</summary>
    public static readonly TimeSpan MessagingReadOnlyAfter = TimeSpan.FromDays(30);
}
