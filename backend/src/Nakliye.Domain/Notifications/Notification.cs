using Nakliye.Domain.Common;

namespace Nakliye.Domain.Notifications;

/// <summary>FR-16: kullanıcıya giden bildirimin türü. Mobil uygulama türe göre ilgili ekranı açar.</summary>
public enum NotificationKind
{
    /// <summary>UC-02 adım 9: şoförün aracına ve tercihlerine uyan yeni ilan.</summary>
    ListingMatch,

    /// <summary>UC-11 1a/2a: şoförün devam eden işinin teslim noktasından çıkan yeni dönüş yükü.</summary>
    ReturnLoadMatch,

    /// <summary>UC-04 adım 2: işverenin ilanına talep geldi.</summary>
    RequestReceived,

    /// <summary>UC-04 adım 6 / UC-10 adım 6: eşleşme oldu, iletişim bilgisi açıldı.</summary>
    Matched,

    /// <summary>Şoförün talebi reddedildi ya da ilan başka şoförle eşleşti.</summary>
    RequestClosed,

    /// <summary>UC-10 adım 5: işverenden teklif geldi.</summary>
    OfferReceived,

    /// <summary>UC-10 6a: şoför teklifi reddetti.</summary>
    OfferDeclined,

    /// <summary>UC-09 / FR-17: talep edilen ilan değişti; yeniden talep gerekir.</summary>
    ListingRevised,

    /// <summary>UC-09 2a: talep edilen ilan iptal edildi.</summary>
    ListingCancelled,

    /// <summary>UC-05 / UC-12: yüklendi, yola çıktı, teslim edildi (FR-18).</summary>
    JobProgress,

    /// <summary>UC-05 adım 5: emanetteki tutar şoföre aktarıldı.</summary>
    PaymentReleased,

    /// <summary>UC-06 adım 1: iş tamamlandı, puan verilebilir.</summary>
    RatingDue,

    /// <summary>UC-13: karşı taraftan yeni mesaj.</summary>
    MessageReceived,

    /// <summary>UC-14 adım 3: karşı taraf itiraz açtı.</summary>
    DisputeOpened,

    /// <summary>UC-14 adım 4: itiraza yanıt geldi.</summary>
    DisputeAnswered,

    /// <summary>UC-14 adım 7: yönetici kararı.</summary>
    DisputeDecided,

    /// <summary>UC-08 adım 5: başvuru ya da belge kararı.</summary>
    AccountReviewed,
}

/// <summary>
/// Bir kullanıcıya giden bildirim (FR-16). Uygulama içindeki bildirim kutusunda kalıcıdır; telefona anlık bildirim
/// (push) olarak ayrıca gönderilir. İş değişikliğiyle aynı işlemde yazılır; gönderim sonradan yapılır (outbox),
/// böylece bildirim servisine ulaşılamaması eşleşme ya da ödeme işlemini bozmaz (NFR-08).
/// </summary>
public sealed class Notification : Entity
{
    public const int MaxTitleLength = 80;

    public const int MaxBodyLength = 240;

    private Notification(Guid id, Guid userId, NotificationKind kind, string title, string body, Guid? jobId, Guid? listingId, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        Kind = kind;
        Title = title;
        Body = body;
        JobId = jobId;
        ListingId = listingId;
        CreatedAt = now;
    }

    private Notification()
    {
    }

    public Guid UserId { get; private set; }

    public NotificationKind Kind { get; private set; }

    public string Title { get; private set; } = string.Empty;

    public string Body { get; private set; } = string.Empty;

    /// <summary>Bildirime dokununca açılacak iş (varsa).</summary>
    public Guid? JobId { get; private set; }

    /// <summary>Bildirime dokununca açılacak ilan (varsa).</summary>
    public Guid? ListingId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? ReadAt { get; private set; }

    /// <summary>Telefona gönderim denendiği an; null ise gönderim kuyruğunda bekliyor.</summary>
    public DateTimeOffset? PushedAt { get; private set; }

    public static Notification Create(
        Guid userId,
        NotificationKind kind,
        string title,
        string body,
        DateTimeOffset now,
        Guid? jobId = null,
        Guid? listingId = null)
    {
        Guard.Against(!Enum.IsDefined(kind), "Bildirim türü geçersiz.");
        return new Notification(
            Guid.NewGuid(),
            Guard.NotEmpty(userId, "Alıcı"),
            kind,
            Guard.NotBlank(title, "Bildirim başlığı", MaxTitleLength),
            Guard.NotBlank(body, "Bildirim metni", MaxBodyLength),
            jobId,
            listingId,
            now);
    }

    public void MarkRead(DateTimeOffset now) => ReadAt ??= now;

    public void MarkPushed(DateTimeOffset now) => PushedAt ??= now;
}
