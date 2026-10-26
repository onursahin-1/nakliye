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

    /// <summary>Hesap silindi: kişisel bilgiler kaldırıldı, kayıt yalnızca geçmiş işler için duruyor.</summary>
    Deleted = 4,
}

/// <summary>Şoför, işveren veya yönetici. Giriş telefon numarası ve tek kullanımlık kodla yapılır (UC-07).</summary>
public sealed partial class User : Entity
{
    public const int MinReasonLength = 5;
    public const int MaxReasonLength = 300;

    /// <summary>Silinen hesabın telefon alanına yazılır; gerçek numara olmadığı için girişte asla eşleşmez.</summary>
    public const string DeletedPhonePrefix = "deleted:";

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

    /// <summary>E.164 biçiminde Türkiye cep telefonu, ör. +905321234567. Silinmiş hesapta "deleted:…".</summary>
    public string Phone { get; private set; } = string.Empty;

    public UserRole Role { get; private set; }

    public UserStatus Status { get; private set; }

    public string? FullName { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>Belgelerin yönetici incelemesine gönderildiği an (UC-07 adım 6). null: henüz gönderilmedi.</summary>
    public DateTimeOffset? SubmittedAt { get; private set; }

    /// <summary>Askıya alınma gerekçesi; kullanıcı giriş yapmaya çalışınca gösterilir.</summary>
    public string? SuspensionReason { get; private set; }

    /// <summary>Askıdan çıkınca dönülecek durum (aktif, onay bekliyor veya reddedildi).</summary>
    public UserStatus? StatusBeforeSuspension { get; private set; }

    public DateTimeOffset? DeletedAt { get; private set; }

    public bool IsDeleted => Status == UserStatus.Deleted;

    /// <summary>Başvuru gönderildi ve yönetici kararı bekleniyor; bu sırada belgeler değiştirilemez.</summary>
    public bool IsUnderReview => Status == UserStatus.PendingApproval && SubmittedAt is not null;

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

    /// <summary>
    /// UC-07 adım 6 ve 7a: belgeler incelemeye gönderilir. Reddedilmiş başvuru düzeltilip yeniden gönderilebilir.
    /// Belgelerin tamam olup olmadığını Application katmanı denetler.
    /// </summary>
    public void SubmitForReview(DateTimeOffset now)
    {
        Guard.Against(Role == UserRole.Admin, "Yönetici hesabı başvuru göndermez.");
        Guard.Against(IsUnderReview, "Başvurun zaten inceleniyor.");
        if (Status == UserStatus.Rejected)
        {
            Resubmit();
        }

        Guard.InState(Status, UserStatus.PendingApproval, "başvuru gönderme");
        SubmittedAt = now;
    }

    /// <summary>
    /// Yönetici hesabı askıya alır: kullanıcı giriş yapamaz. Askıdan çıkınca önceki durumuna döner.
    /// </summary>
    public void Suspend(string reason)
    {
        Guard.Against(Status is UserStatus.Suspended or UserStatus.Deleted, "Hesap zaten askıda ya da silinmiş.");
        var text = Guard.NotBlank(reason, "Askıya alma gerekçesi", MaxReasonLength);
        Guard.Against(text.Length < MinReasonLength, $"Askıya alma gerekçesi en az {MinReasonLength} karakter olmalı.");
        StatusBeforeSuspension = Status;
        SuspensionReason = text;
        Status = UserStatus.Suspended;
    }

    public void Reactivate()
    {
        Guard.InState(Status, UserStatus.Suspended, "yeniden açma");
        Status = StatusBeforeSuspension ?? UserStatus.Active;
        StatusBeforeSuspension = null;
        SuspensionReason = null;
    }

    /// <summary>
    /// Hesabı siler (KVKK): ad ve telefon kaldırılır, satır geçmiş işlerin bağlantısı için "silinmiş kullanıcı" olarak kalır.
    /// Belgeler, araç ve firma gibi bağlı kişisel veriler Application katmanında silinir. Numara yeniden kayıt olabilir.
    /// </summary>
    public void Anonymize(DateTimeOffset now)
    {
        Guard.Against(IsDeleted, "Hesap zaten silinmiş.");
        Phone = DeletedPhonePrefix + Id.ToString("N");
        FullName = null;
        SuspensionReason = null;
        StatusBeforeSuspension = null;
        Status = UserStatus.Deleted;
        DeletedAt = now;
    }

    [GeneratedRegex(@"^\+905\d{9}$")]
    private static partial Regex TurkishMobile();
}
