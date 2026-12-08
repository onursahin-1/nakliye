using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Auth;

/// <summary>
/// UC-07: telefonla giriş ve kayıt.
/// Akış: kod iste → kodu doğrula → (hesap yoksa) rol seçip kayıt ol → erişim + yenileme token'ı.
/// </summary>
public sealed class AuthService(
    IUserRepository users,
    IOtpChallengeRepository otps,
    IRefreshTokenRepository refreshTokens,
    IUnitOfWork unitOfWork,
    IOtpCodeGenerator codeGenerator,
    ISecretHasher hasher,
    ITokenIssuer tokens,
    ISmsSender sms,
    IClock clock,
    AuthSettings settings)
{
    /// <summary>UC-07 adım 1–2. Kilitli numaraya ve bekleme süresi dolmadan yeni kod gönderilmez (R1, R7).</summary>
    public async Task<OtpRequested> RequestOtpAsync(string phone, CancellationToken cancellationToken)
    {
        var normalized = User.NormalizePhone(phone);
        var now = clock.UtcNow;
        var latest = await otps.FindLatestAsync(normalized, cancellationToken);
        EnsureCanSendNewCode(latest, now);

        var code = codeGenerator.Generate();
        var challenge = OtpChallenge.Create(normalized, hasher.Hash(code), now);
        otps.Add(challenge);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        await sms.SendOtpAsync(normalized, code, cancellationToken);

        return new OtpRequested(challenge.ExpiresAt, now + settings.ResendCooldown, settings.ExposeOtpCode ? code : null);
    }

    /// <summary>UC-07 adım 3 ve 3a. Hatalı deneme sayısı kaydedilir; 3. hatada numara kilitlenir.</summary>
    public async Task<VerifyResult> VerifyOtpAsync(string phone, string code, CancellationToken cancellationToken)
    {
        var normalized = User.NormalizePhone(phone);
        var now = clock.UtcNow;
        await VerifyCodeAsync(normalized, code, now, cancellationToken);

        var user = await users.FindByPhoneAsync(normalized, cancellationToken);
        if (user is null)
        {
            return new VerifyResult(VerifyOutcome.RegistrationRequired, null, tokens.IssueRegistrationToken(normalized, now));
        }

        EnsureNotSuspended(user);
        if (user.Role == UserRole.Admin)
        {
            throw new AppException(AppErrorCode.Forbidden, "Yönetici hesabı mobil uygulamada kullanılamaz; yönetim panelinden giriş yap.");
        }

        return new VerifyResult(VerifyOutcome.Authenticated, await CreateSessionAsync(user, now, settings.RefreshTokenLifetime, cancellationToken), null);
    }

    /// <summary>
    /// UC-08 ön koşulu: yönetim paneline giriş. Kod doğrulaması aynıdır; numara yönetici değilse oturum açılmaz
    /// ve kayıt bileti de verilmez. Yönetici oturumu kısa tutulur ve yenilemeyle uzamaz.
    /// </summary>
    public async Task<Session> VerifyAdminOtpAsync(string phone, string code, CancellationToken cancellationToken)
    {
        var normalized = User.NormalizePhone(phone);
        var now = clock.UtcNow;
        await VerifyCodeAsync(normalized, code, now, cancellationToken);

        var user = await users.FindByPhoneAsync(normalized, cancellationToken);
        if (user is not { Role: UserRole.Admin, Status: UserStatus.Active })
        {
            throw new AppException(AppErrorCode.Forbidden, "Bu numaranın yönetim paneline erişimi yok.");
        }

        return await CreateSessionAsync(user, now, settings.AdminSessionLifetime, cancellationToken);
    }

    /// <summary>UC-07 adım 4: rol seçilir, hesap "onay bekliyor" durumunda açılır.</summary>
    public async Task<Session> RegisterAsync(string registrationToken, UserRole role, CancellationToken cancellationToken)
    {
        var phone = await tokens.ReadRegistrationTokenAsync(registrationToken)
            ?? throw new AppException(AppErrorCode.Unauthorized, "Kayıt biletinin süresi dolmuş. Numaranı yeniden doğrula.");

        if (await users.FindByPhoneAsync(phone, cancellationToken) is not null)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu numarayla açılmış bir hesap zaten var.");
        }

        var now = clock.UtcNow;
        var user = User.Register(phone, role, now);
        users.Add(user);
        if (role == UserRole.Driver)
        {
            users.AddDriverProfile(DriverProfile.CreateFor(user.Id));
        }

        return await CreateSessionAsync(user, now, settings.RefreshTokenLifetime, cancellationToken);
    }

    /// <summary>
    /// Yenileme token'ı her kullanımda yenisiyle değiştirilir (rotasyon). İptal edilmiş bir token
    /// yeniden gelirse çalınmış olabileceği varsayılır ve kullanıcının tüm oturumları kapatılır (R6).
    /// </summary>
    public async Task<Session> RefreshAsync(string refreshToken, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var stored = await refreshTokens.FindByHashAsync(hasher.Hash(refreshToken ?? string.Empty), cancellationToken)
            ?? throw SessionExpired();

        if (stored.RevokedAt is not null)
        {
            await RevokeAllAsync(stored.UserId, now, cancellationToken);
            throw SessionExpired();
        }

        if (!stored.IsActive(now))
        {
            throw SessionExpired();
        }

        stored.Revoke(now);
        var user = await users.FindByIdAsync(stored.UserId, cancellationToken);
        if (user is null || user.Status is UserStatus.Suspended or UserStatus.Deleted)
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
            throw SessionExpired();
        }

        // Yönetici oturumu ilk girişten itibaren sabit sürelidir; yenileme süreyi uzatmaz.
        var lifetime = user.Role == UserRole.Admin ? stored.ExpiresAt - now : settings.RefreshTokenLifetime;
        return await CreateSessionAsync(user, now, lifetime, cancellationToken);
    }

    public async Task LogoutAsync(string refreshToken, CancellationToken cancellationToken)
    {
        var stored = await refreshTokens.FindByHashAsync(hasher.Hash(refreshToken ?? string.Empty), cancellationToken);
        if (stored is { RevokedAt: null })
        {
            stored.Revoke(clock.UtcNow);
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<UserInfo> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(userId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        return UserInfo.From(user);
    }

    private static void EnsureNotSuspended(User user)
    {
        if (user.Status == UserStatus.Suspended)
        {
            throw new AppException(AppErrorCode.Forbidden, $"Hesabın askıya alındı: {user.SuspensionReason} Destek ekibiyle iletişime geç.");
        }
    }

    private void EnsureCanSendNewCode(OtpChallenge? latest, DateTimeOffset now)
    {
        if (latest is null)
        {
            return;
        }

        if (latest.IsLocked(now))
        {
            throw new AppException(AppErrorCode.Locked, "Çok fazla hatalı deneme yapıldı. Numaran geçici olarak kilitli.", latest.LockedUntil);
        }

        var resendAt = latest.CreatedAt + settings.ResendCooldown;
        if (latest.ConsumedAt is null && now < resendAt)
        {
            throw new AppException(AppErrorCode.TooManyRequests, "Yeni kod istemek için biraz bekle.", resendAt);
        }
    }

    private async Task VerifyCodeAsync(string normalized, string code, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var challenge = await otps.FindLatestAsync(normalized, cancellationToken)
            ?? throw new AppException(AppErrorCode.Validation, "Önce doğrulama kodu iste.");

        var result = challenge.Verify(hasher.Verify(code ?? string.Empty, challenge.CodeHash), now);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        ThrowIfNotSuccessful(result, challenge);
    }

    private static void ThrowIfNotSuccessful(OtpVerificationResult result, OtpChallenge challenge)
    {
        switch (result)
        {
            case OtpVerificationResult.Success:
                return;
            case OtpVerificationResult.Locked:
                throw new AppException(AppErrorCode.Locked, "3 hatalı deneme yapıldı. Numaran 10 dakika kilitlendi.", challenge.LockedUntil);
            case OtpVerificationResult.Expired:
                throw new AppException(AppErrorCode.Validation, "Kodun süresi doldu. Yeni kod iste.");
            default:
                var remaining = OtpChallenge.MaxAttempts - challenge.AttemptCount;
                throw new AppException(AppErrorCode.Validation, $"Kod yanlış. {remaining} deneme hakkın kaldı.");
        }
    }

    private async Task<Session> CreateSessionAsync(User user, DateTimeOffset now, TimeSpan lifetime, CancellationToken cancellationToken)
    {
        var access = tokens.IssueAccessToken(user, now);
        var refreshValue = tokens.CreateRefreshTokenValue();
        refreshTokens.Add(RefreshToken.Issue(user.Id, hasher.Hash(refreshValue), now, lifetime));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new Session(access.Value, access.ExpiresAt, refreshValue, UserInfo.From(user));
    }

    private async Task RevokeAllAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        foreach (var token in await refreshTokens.FindActiveForUserAsync(userId, now, cancellationToken))
        {
            token.Revoke(now);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private static AppException SessionExpired() =>
        new(AppErrorCode.Unauthorized, "Oturumun sona erdi. Yeniden giriş yap.");
}
