using System.Text.RegularExpressions;
using Nakliye.Domain.Common;

namespace Nakliye.Domain.Users;

public enum UserRole
{
    Driver = 0,
    Shipper = 1,
    Admin = 2,
}

public enum UserStatus
{
    /// <summary>Belgeleri yönetici onayı bekliyor (UC-07, UC-08).</summary>
    PendingApproval = 0,
    Active = 1,
    Rejected = 2,
    Suspended = 3,
}

/// <summary>Şoför, işveren veya yönetici. Giriş telefon numarası ve tek kullanımlık kodla yapılır (UC-07).</summary>
public sealed partial class User : Entity
{
    private User(Guid id, string phone, UserRole role, UserStatus status, DateTimeOffset now)
        : base(id)
    {
        Phone = phone;
        Role = role;
        Status = status;
        CreatedAt = now;
    }

    private User()
    {
    }

    /// <summary>E.164 biçiminde Türkiye cep telefonu, ör. +905321234567.</summary>
    public string Phone { get; private set; } = string.Empty;

    public UserRole Role { get; private set; }

    public UserStatus Status { get; private set; }

    public string? FullName { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>UC-07: şoför veya işveren olarak kayıt. Hesap belge onayına kadar beklemede kalır.</summary>
    public static User Register(string phone, UserRole role, DateTimeOffset now)
    {
        Guard.Against(role == UserRole.Admin, "Yönetici hesabı kayıt ekranından açılamaz.");
        return new User(Guid.NewGuid(), NormalizePhone(phone), role, UserStatus.PendingApproval, now);
    }

    public static User CreateAdmin(string phone, DateTimeOffset now) =>
        new(Guid.NewGuid(), NormalizePhone(phone), UserRole.Admin, UserStatus.Active, now);

    /// <summary>Boşlukları atar ve numaranın +905XXXXXXXXX biçiminde olduğunu doğrular.</summary>
    public static string NormalizePhone(string phone)
    {
        var compact = string.Concat((phone ?? string.Empty).Where(c => !char.IsWhiteSpace(c)));
        Guard.Against(!TurkishMobile().IsMatch(compact), "Telefon numarası +905XXXXXXXXX biçiminde olmalı.");
        return compact;
    }

    public void SetFullName(string fullName) => FullName = Guard.NotBlank(fullName, "Ad soyad", 100);

    /// <summary>UC-08: yönetici belgeleri onaylar.</summary>
    public void Activate()
    {
        Guard.InState(Status, UserStatus.PendingApproval, "hesap onayı");
        Status = UserStatus.Active;
    }

    /// <summary>UC-08: yönetici belgeleri reddeder.</summary>
    public void Reject()
    {
        Guard.InState(Status, UserStatus.PendingApproval, "hesap reddi");
        Status = UserStatus.Rejected;
    }

    /// <summary>UC-07 7a: kullanıcı belgelerini düzeltip yeniden gönderir.</summary>
    public void Resubmit()
    {
        Guard.InState(Status, UserStatus.Rejected, "yeniden başvuru");
        Status = UserStatus.PendingApproval;
    }

    public void Suspend()
    {
        Guard.InState(Status, UserStatus.Active, "askıya alma");
        Status = UserStatus.Suspended;
    }

    [GeneratedRegex(@"^\+905\d{9}$")]
    private static partial Regex TurkishMobile();
}
