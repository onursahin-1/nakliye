using System.Globalization;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Matching;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Notifications;

/// <summary>
/// FR-16: iş olaylarında ilgili kullanıcıya bildirim yazar. Bildirim, çağıran servisin kaydıyla aynı işlemde
/// (<see cref="IUnitOfWork"/>) saklanır; telefona gönderimi <see cref="PushDispatcher"/> sonradan yapar.
/// Metinlerde telefon, plaka ya da mesaj içeriği yer almaz (NFR-03): anlık bildirim kilit ekranında görünür.
/// </summary>
public sealed class Notifier(INotificationRepository notifications, IClock clock)
{
    /// <summary>Yeni bir ilan için en fazla bu kadar şoföre bildirim gider (en uygunları önce).</summary>
    public const int MaxListingAlerts = 200;

    // Sunucu imajında kültür verisi olmasa da "12.345,50" biçimi.
    private static readonly NumberFormatInfo Lira = new() { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };

    /// <summary>UC-02 adım 9: ilana uyan şoförlere.</summary>
    public void ListingMatch(IEnumerable<Guid> driverIds, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(driverIds);
        ArgumentNullException.ThrowIfNull(listing);
        foreach (var driverId in driverIds.Take(MaxListingAlerts))
        {
            Send(driverId, NotificationKind.ListingMatch, $"Sana uygun yeni yük: {Route(listing)}", $"Yükleme {TurkeyTime.Format(listing.PickupFrom)}, navlun {Money(listing.Freight)}.", listingId: listing.Id);
        }
    }

    /// <summary>
    /// UC-11 1a/2a: devam eden işinin teslim noktasından çıkan yeni ilan. Bildirime dokununca o işin dönüş yükü listesi
    /// açılır (jobId). Aynı ilan için bu şoföre ayrıca "uygun yük" bildirimi gitmez.
    /// </summary>
    public void ReturnLoadMatch(Job job, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(listing);
        Send(job.DriverId, NotificationKind.ReturnLoadMatch, $"Dönüş yükü: {Route(listing)}", $"Teslim noktana yakın, teslimden sonra yüklenecek yeni bir ilan var. Navlun {Money(listing.Freight)}.", job.Id, listing.Id);
    }

    /// <summary>UC-04 adım 2: işverene.</summary>
    public void RequestReceived(Listing listing)
    {
        ArgumentNullException.ThrowIfNull(listing);
        Send(listing.ShipperId, NotificationKind.RequestReceived, "İlanına talep geldi", $"{Route(listing)} ilanın için bir şoför işi almak istiyor. Şoförü inceleyip onaylayabilirsin.", listingId: listing.Id);
    }

    /// <summary>UC-04 adım 6 ve UC-10 adım 6: eşleşmeyi yapmayan tarafa.</summary>
    public void Matched(Job job, Listing listing, Guid actorId)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(listing);
        if (actorId == job.ShipperId)
        {
            Send(job.DriverId, NotificationKind.Matched, "Talebin onaylandı", $"{Route(listing)} işi senin. İşverenin iletişim bilgileri iş ekranında.", job.Id);
        }
        else
        {
            Send(job.ShipperId, NotificationKind.Matched, "Teklifin kabul edildi", $"{Route(listing)} işi eşleşti. Şoförün iletişim bilgileri iş ekranında.", job.Id);
        }
    }

    /// <summary>Şoförün talebi reddedildi, ilan başka şoförle eşleşti ya da teklif geri çekildi.</summary>
    public void RequestClosed(JobRequest request, Listing listing, bool matchedElsewhere)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(listing);
        var (title, body) = request.Direction == JobRequestDirection.ShipperOffer
            ? ("Teklif geri çekildi", $"{Route(listing)} ilanı başka bir şoförle eşleşti.")
            : ("Talebin kabul edilmedi", matchedElsewhere
                ? $"{Route(listing)} ilanı başka bir şoförle eşleşti."
                : $"{Route(listing)} ilanının işvereni talebini reddetti.");
        Send(request.DriverId, NotificationKind.RequestClosed, title, body, listingId: listing.Id);
    }

    /// <summary>
    /// UC-04 4a: işveren talebe süresinde yanıt vermedi, şoföre. UC-10 6a: şoför teklife süresinde yanıt vermedi, işverene.
    /// </summary>
    public void RequestExpired(JobRequest request, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(listing);
        if (request.Direction == JobRequestDirection.ShipperOffer)
        {
            Send(listing.ShipperId, NotificationKind.OfferDeclined, "Teklifin süresi doldu", $"{Route(listing)} için gönderdiğin teklife şoför süresinde yanıt vermedi. Başka şoförlere teklif gönderebilirsin.", listingId: listing.Id);
        }
        else
        {
            Send(request.DriverId, NotificationKind.RequestClosed, "Talebin yanıtlanmadı", $"{Route(listing)} ilanının işvereni talebine süresinde yanıt vermedi; talep düştü.", listingId: listing.Id);
        }
    }

    /// <summary>UC-10 adım 5: şoföre.</summary>
    public void OfferReceived(JobRequest request, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(listing);
        Send(request.DriverId, NotificationKind.OfferReceived, "Yeni iş teklifi", $"{Route(listing)} için bir işveren sana teklif gönderdi. Teklif {TurkeyTime.Format(request.ExpiresAt)} saatine kadar geçerli.", listingId: listing.Id);
    }

    /// <summary>UC-10 6a: işverene.</summary>
    public void OfferDeclined(Listing listing)
    {
        ArgumentNullException.ThrowIfNull(listing);
        Send(listing.ShipperId, NotificationKind.OfferDeclined, "Teklif reddedildi", $"{Route(listing)} için gönderdiğin teklifi şoför reddetti. Uygun başka şoförlere teklif gönderebilirsin.", listingId: listing.Id);
    }

    /// <summary>UC-09 / FR-17: ilanı talep etmiş şoförlere.</summary>
    public void ListingRevised(IEnumerable<Guid> driverIds, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(driverIds);
        ArgumentNullException.ThrowIfNull(listing);
        foreach (var driverId in driverIds)
        {
            Send(driverId, NotificationKind.ListingRevised, "Talep ettiğin ilan değişti", $"{Route(listing)} ilanının koşulları güncellendi. Yeni koşulları inceleyip yeniden talep gönderebilirsin.", listingId: listing.Id);
        }
    }

    /// <summary>UC-09 2a: ilanı talep etmiş şoförlere.</summary>
    public void ListingCancelled(IEnumerable<Guid> driverIds, Listing listing)
    {
        ArgumentNullException.ThrowIfNull(driverIds);
        ArgumentNullException.ThrowIfNull(listing);
        foreach (var driverId in driverIds)
        {
            Send(driverId, NotificationKind.ListingCancelled, "İlan iptal edildi", $"{Route(listing)} ilanı işveren tarafından iptal edildi.", listingId: listing.Id);
        }
    }

    /// <summary>UC-05 / UC-12: şoförün işaretlediği adım işverene (FR-18).</summary>
    public void JobProgress(Job job)
    {
        ArgumentNullException.ThrowIfNull(job);
        var (title, body) = job.Status switch
        {
            JobStatus.Loaded => ("Yük yüklendi", "Şoför yüklemeyi fotoğrafla işaretledi."),
            JobStatus.InTransit => ("Şoför yola çıktı", "Yükün yolda. Teslimde fotoğraflı bildirim alacaksın."),
            JobStatus.Delivered => ("Yük teslim edildi", "Teslimi kontrol edip onayla. 48 saat içinde onay ya da itiraz olmazsa teslim otomatik onaylanır."),
            _ => (null, null),
        };
        if (title is not null)
        {
            Send(job.ShipperId, NotificationKind.JobProgress, title, body!, job.Id);
        }
    }

    /// <summary>UC-12 adım 1: şoför yükleme noktasına vardı, işverene.</summary>
    public void ArrivedAtPickup(Job job)
    {
        ArgumentNullException.ThrowIfNull(job);
        Send(job.ShipperId, NotificationKind.JobProgress, "Şoför yükleme noktasında", "Şoför yükleme noktasına vardığını bildirdi. Yükün hazır olduğundan emin ol.", job.Id);
    }

    /// <summary>UC-12 3a: şoför gecikme bildirdi, işverene. Neden metni bildirime konmaz; iş ekranında görünür.</summary>
    public void DelayReported(Job job)
    {
        ArgumentNullException.ThrowIfNull(job);
        var eta = job.EstimatedArrivalAt is { } at ? TurkeyTime.Format(at) : "belirsiz";
        Send(job.ShipperId, NotificationKind.JobProgress, "Gecikme bildirildi", $"Şoförün yeni tahmini varışı {eta}. Nedeni iş ekranında.", job.Id);
    }

    /// <summary>UC-05 adım 5–6: ödeme şoföre geçti; iki taraf puanlamaya çağrılır (UC-06 adım 1).</summary>
    public void Settled(Job job, decimal driverAmount)
    {
        ArgumentNullException.ThrowIfNull(job);
        Send(job.DriverId, NotificationKind.PaymentReleased, "Ödemen aktarıldı", $"Teslim onaylandı; {Money(driverAmount)} hesabına aktarıldı.", job.Id);
        RatingDue(job);
    }

    /// <summary>UC-14 adım 3: itiraz açılmayan tarafa.</summary>
    public void DisputeOpened(Job job, Guid openedBy)
    {
        ArgumentNullException.ThrowIfNull(job);
        Send(Other(job, openedBy), NotificationKind.DisputeOpened, "İşe itiraz açıldı", "Karşı taraf teslim için itiraz açtı. 48 saat içinde açıklamanı ekleyebilirsin; ödeme karar verilene kadar emanette.", job.Id);
    }

    /// <summary>UC-14 adım 4: itirazı açana.</summary>
    public void DisputeAnswered(Job job, Guid openedBy)
    {
        ArgumentNullException.ThrowIfNull(job);
        Send(openedBy, NotificationKind.DisputeAnswered, "İtirazına yanıt geldi", "Karşı taraf itirazına açıklama ekledi. Yönetici iki tarafı da inceleyip karar verecek.", job.Id);
    }

    /// <summary>UC-14 adım 7: iki tarafa karar ve para hareketi; iş tamamlandığı için puanlama açılır.</summary>
    public void DisputeDecided(Job job, DisputeSplit split)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(split);
        var driverText = split.DriverAmount > 0
            ? $"{Money(split.DriverAmount)} hesabına aktarıldı."
            : "Navlun işverene iade edildi.";
        var shipperText = split.ShipperRefund > 0
            ? $"{Money(split.ShipperRefund)} sana iade edildi."
            : "Ödeme şoföre aktarıldı.";
        Send(job.DriverId, NotificationKind.DisputeDecided, "İtiraz sonuçlandı", $"Yönetici kararını verdi: {driverText} Gerekçe iş ekranında.", job.Id);
        Send(job.ShipperId, NotificationKind.DisputeDecided, "İtiraz sonuçlandı", $"Yönetici kararını verdi: {shipperText} Gerekçe iş ekranında.", job.Id);
        RatingDue(job);
    }

    /// <summary>
    /// UC-13: karşı tarafa yeni mesaj. Mesaj metni bildirime konmaz (kilit ekranı, NFR-03). Alıcının bu yazışma için
    /// okunmamış bildirimi varsa yenisi eklenmez; yazışmayı açınca ilk bildirim de okundu olur.
    /// </summary>
    public async Task MessageReceivedAsync(Job job, Guid senderId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(job);
        var recipient = Other(job, senderId);
        if (await notifications.HasUnreadAsync(recipient, NotificationKind.MessageReceived, job.Id, cancellationToken))
        {
            return;
        }

        var title = senderId == job.DriverId ? "Şoförden yeni mesaj" : "İşverenden yeni mesaj";
        Send(recipient, NotificationKind.MessageReceived, title, "İş yazışmasında okunmamış mesajın var.", job.Id);
    }

    /// <summary>Kullanıcı yazışmayı açtı: bu işin mesaj bildirimleri okundu olur. Değişiklik olduysa true.</summary>
    public async Task<bool> ClearMessageAlertsAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var alerts = (await notifications.ListUnreadAsync(userId, cancellationToken))
            .Where(item => item.Kind == NotificationKind.MessageReceived && item.JobId == jobId)
            .ToList();
        foreach (var alert in alerts)
        {
            alert.MarkRead(now);
        }

        return alerts.Count > 0;
    }

    /// <summary>UC-08 adım 5: başvuru sahibine karar.</summary>
    public void AccountReviewed(User user, bool documentUpdate)
    {
        ArgumentNullException.ThrowIfNull(user);
        var (title, body) = user.Status switch
        {
            UserStatus.Active when documentUpdate => ("Belge incelemen tamamlandı", "Yönetici yeni belgelerini inceledi. Sonucu Belgelerim ekranında görebilirsin."),
            UserStatus.Active => ("Hesabın onaylandı", user.Role == UserRole.Driver ? "Artık yük arayıp iş alabilirsin." : "Artık yük ilanı verebilirsin."),
            _ => ("Başvurunda düzeltme gerekiyor", "Reddedilen belgeleri ve gerekçesini Belgelerim ekranında görebilir, yenileyip yeniden gönderebilirsin."),
        };
        Send(user.Id, NotificationKind.AccountReviewed, title, body);
    }

    private void RatingDue(Job job)
    {
        const string Body = "İş tamamlandı. 7 gün içinde karşı tarafı puanlayabilirsin.";
        Send(job.DriverId, NotificationKind.RatingDue, "İşi puanla", Body, job.Id);
        Send(job.ShipperId, NotificationKind.RatingDue, "İşi puanla", Body, job.Id);
    }

    private void Send(Guid userId, NotificationKind kind, string title, string body, Guid? jobId = null, Guid? listingId = null) =>
        notifications.Add(Notification.Create(userId, kind, title, body, clock.UtcNow, jobId, listingId));

    private static Guid Other(Job job, Guid userId) => userId == job.DriverId ? job.ShipperId : job.DriverId;

    private static string Route(Listing listing) => $"{listing.PickupProvince} → {listing.DeliveryProvince}";

    internal static string Money(decimal amount) => amount.ToString("#,0.##", Lira) + " TL";
}
