using Nakliye.Domain.Common;

namespace Nakliye.Domain.Auth;

/// <summary>Oturum yenileme token'ı (R6). Token'ın kendisi değil özeti saklanır; her kullanımda yenisiyle değiştirilir.</summary>
public sealed class RefreshToken : Entity
{
    private RefreshToken(Guid id, Guid userId, string tokenHash, DateTimeOffset now, TimeSpan lifetime)
        : base(id)
    {
        UserId = userId;
        TokenHash = tokenHash;
        CreatedAt = now;
        ExpiresAt = now + lifetime;
    }

    private RefreshToken()
    {
    }

    public Guid UserId { get; private set; }

    public string TokenHash { get; private set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    public DateTimeOffset? RevokedAt { get; private set; }

    public static RefreshToken Issue(Guid userId, string tokenHash, DateTimeOffset now, TimeSpan lifetime)
    {
        Guard.Against(lifetime <= TimeSpan.Zero, "Token ömrü pozitif olmalı.");
        return new RefreshToken(Guid.NewGuid(), Guard.NotEmpty(userId, "Kullanıcı"), Guard.NotBlank(tokenHash, "Token özeti", 200), now, lifetime);
    }

    public bool IsActive(DateTimeOffset now) => RevokedAt is null && now < ExpiresAt;

    public void Revoke(DateTimeOffset now)
    {
        Guard.Against(RevokedAt is not null, "Token zaten iptal edilmiş.");
        RevokedAt = now;
    }
}
