using Nakliye.Domain.Users;

namespace Nakliye.Application.Abstractions;

/// <summary>Tek kullanımlık kodu SMS ile gönderir. Ders projesinde sahte servis kodu log'a yazar.</summary>
public interface ISmsSender
{
    Task SendOtpAsync(string phone, string code, CancellationToken cancellationToken);
}

/// <summary>6 haneli tek kullanımlık kod üretir.</summary>
public interface IOtpCodeGenerator
{
    string Generate();
}

/// <summary>
/// Kod ve yenileme token'ı gibi sırları veritabanına yazmadan önce özetler (HMAC).
/// Aynı girdi aynı özeti verir; bu sayede yenileme token'ı özetinden aranabilir.
/// </summary>
public interface ISecretHasher
{
    string Hash(string secret);

    /// <summary>Sabit zamanlı karşılaştırma.</summary>
    bool Verify(string secret, string hash);
}

public sealed record AccessToken(string Value, DateTimeOffset ExpiresAt);

/// <summary>Erişim, kayıt ve yenileme token'larını üretir.</summary>
public interface ITokenIssuer
{
    AccessToken IssueAccessToken(User user, DateTimeOffset now);

    /// <summary>Kodu doğrulanmış ama henüz hesabı olmayan numara için kısa ömürlü kayıt bileti.</summary>
    string IssueRegistrationToken(string phone, DateTimeOffset now);

    /// <summary>Bilet geçerliyse içindeki telefon numarasını, değilse null döner.</summary>
    Task<string?> ReadRegistrationTokenAsync(string token);

    /// <summary>Tahmin edilemez yenileme token'ı değeri.</summary>
    string CreateRefreshTokenValue();
}
