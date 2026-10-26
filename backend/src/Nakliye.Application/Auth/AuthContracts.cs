using Nakliye.Domain.Users;

namespace Nakliye.Application.Auth;

/// <summary>Kimlik doğrulama ayarları. Değerler yapılandırmadan (appsettings) gelir.</summary>
/// <param name="AdminSessionLifetime">Yönetici oturumunun toplam süresi; yenileme bu süreyi uzatmaz.</param>
public sealed record AuthSettings(
    TimeSpan ResendCooldown,
    TimeSpan RefreshTokenLifetime,
    TimeSpan AdminSessionLifetime,
    bool ExposeOtpCode);

public sealed record UserInfo(Guid Id, string Phone, UserRole Role, UserStatus Status, string? FullName, DateTimeOffset? SubmittedAt)
{
    public static UserInfo From(User user)
    {
        ArgumentNullException.ThrowIfNull(user);
        return new UserInfo(user.Id, user.Phone, user.Role, user.Status, user.FullName, user.SubmittedAt);
    }
}

public sealed record Session(string AccessToken, DateTimeOffset AccessTokenExpiresAt, string RefreshToken, UserInfo User);

/// <param name="DevCode">Yalnızca geliştirme ortamında dolu gelir; gerçek SMS olmadan denemek için.</param>
public sealed record OtpRequested(DateTimeOffset ExpiresAt, DateTimeOffset ResendAvailableAt, string? DevCode);

public enum VerifyOutcome
{
    /// <summary>Numaranın hesabı var; oturum açıldı.</summary>
    Authenticated = 0,

    /// <summary>Numara doğrulandı ama hesap yok; rol seçilip kayıt tamamlanmalı (UC-07 adım 4).</summary>
    RegistrationRequired = 1,
}

public sealed record VerifyResult(VerifyOutcome Outcome, Session? Session, string? RegistrationToken);
