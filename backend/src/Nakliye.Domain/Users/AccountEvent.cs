using Nakliye.Domain.Common;

namespace Nakliye.Domain.Users;

public enum AccountEventType
{
    AdminAdded = 0,
    Suspended = 1,
    Reactivated = 2,
    Deleted = 3,
}

/// <summary>
/// Yöneticinin bir hesap üzerinde yaptığı işlem (ekleme, askıya alma, yeniden açma, silme).
/// Yalnızca eklenir; hesap silinse de kim, ne zaman ve neden yaptı bilgisi kalır.
/// </summary>
public sealed class AccountEvent : Entity
{
    private AccountEvent(Guid id, Guid userId, AccountEventType type, string? reason, Guid actorId, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        Type = type;
        Reason = reason;
        ActorId = actorId;
        OccurredAt = now;
    }

    private AccountEvent()
    {
    }

    public Guid UserId { get; private set; }

    public AccountEventType Type { get; private set; }

    public string? Reason { get; private set; }

    /// <summary>İşlemi yapan yönetici.</summary>
    public Guid ActorId { get; private set; }

    public DateTimeOffset OccurredAt { get; private set; }

    public static AccountEvent Record(Guid userId, AccountEventType type, Guid actorId, DateTimeOffset now, string? reason = null) =>
        new(Guid.NewGuid(), Guard.NotEmpty(userId, "Kullanıcı"), type, reason, Guard.NotEmpty(actorId, "Yönetici"), now);
}
