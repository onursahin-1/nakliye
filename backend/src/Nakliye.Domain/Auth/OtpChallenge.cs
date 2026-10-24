using Nakliye.Domain.Common;

namespace Nakliye.Domain.Auth;

public enum OtpVerificationResult
{
    Success = 0,
    Invalid = 1,
    Expired = 2,
    Locked = 3,
}

/// <summary>
/// Telefon numarasına gönderilen tek kullanımlık kod (UC-07). Kodun kendisi değil özeti saklanır;
/// özetin karşılaştırılması Application katmanındaki servisin işidir.
/// </summary>
public sealed class OtpChallenge : Entity
{
    public const int MaxAttempts = 3;
    public static readonly TimeSpan Validity = TimeSpan.FromMinutes(5);
    public static readonly TimeSpan LockDuration = TimeSpan.FromMinutes(10);

    private OtpChallenge(Guid id, string phone, string codeHash, DateTimeOffset now)
        : base(id)
    {
        Phone = phone;
        CodeHash = codeHash;
        CreatedAt = now;
        ExpiresAt = now + Validity;
    }

    private OtpChallenge()
    {
    }

    public string Phone { get; private set; } = string.Empty;

    public string CodeHash { get; private set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    public int AttemptCount { get; private set; }

    public DateTimeOffset? LockedUntil { get; private set; }

    public DateTimeOffset? ConsumedAt { get; private set; }

    public static OtpChallenge Create(string phone, string codeHash, DateTimeOffset now) =>
        new(Guid.NewGuid(), Guard.NotBlank(phone, "Telefon", 20), Guard.NotBlank(codeHash, "Kod özeti", 200), now);

    public bool IsLocked(DateTimeOffset now) => LockedUntil is { } until && until > now;

    /// <summary>UC-07 adım 3 ve alternatif akış 3a: 3 hatalı denemeden sonra numara 10 dakika kilitlenir (R1).</summary>
    public OtpVerificationResult Verify(bool codeMatches, DateTimeOffset now)
    {
        if (IsLocked(now))
        {
            return OtpVerificationResult.Locked;
        }

        if (ConsumedAt is not null || now > ExpiresAt)
        {
            return OtpVerificationResult.Expired;
        }

        if (codeMatches)
        {
            ConsumedAt = now;
            return OtpVerificationResult.Success;
        }

        return RegisterFailure(now);
    }

    private OtpVerificationResult RegisterFailure(DateTimeOffset now)
    {
        AttemptCount++;
        if (AttemptCount < MaxAttempts)
        {
            return OtpVerificationResult.Invalid;
        }

        LockedUntil = now + LockDuration;
        return OtpVerificationResult.Locked;
    }
}
