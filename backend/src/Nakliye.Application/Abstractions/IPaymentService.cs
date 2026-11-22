namespace Nakliye.Application.Abstractions;

/// <summary>
/// Emanet (escrow) ödeme servisi. Ders projesinde Infrastructure'daki sahte servis kullanılır;
/// gerçek sanal POS eklendiğinde yalnızca uygulama sınıfı değişir (NFR-08).
/// Aktarım ve iade, aynı emanet referansı için idempotenttir: aynı işlem ikinci kez istenirse para hareket etmez
/// (sağlayıcıda idempotency anahtarı). Eşzamanlı iki onayda ikinci kayıt veritabanında da reddedilir (NFR-04).
/// </summary>
public interface IPaymentService
{
    /// <summary>UC-04: eşleşmede navlunu emanete alır, emanet referansını döner.</summary>
    Task<string> HoldAsync(Guid jobId, decimal amount, CancellationToken cancellationToken);

    /// <summary>UC-05: teslim onayında şoföre payını aktarır.</summary>
    Task ReleaseAsync(string holdReference, decimal driverPayout, CancellationToken cancellationToken);

    /// <summary>UC-14: itirazda işverene iade eder.</summary>
    Task RefundAsync(string holdReference, decimal amount, CancellationToken cancellationToken);
}
