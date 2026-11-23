using Nakliye.Domain.Common;

namespace Nakliye.Domain.Listings;

public enum JobRequestDirection
{
    /// <summary>UC-04: şoför "İşi al" der.</summary>
    DriverRequest = 0,

    /// <summary>UC-10: işveren şoföre teklif gönderir.</summary>
    ShipperOffer = 1,
}

public enum JobRequestStatus
{
    Pending = 0,
    Accepted = 1,
    Rejected = 2,
    Expired = 3,
    Withdrawn = 4,

    /// <summary>UC-09 adım 5: işveren ilanı değiştirdi; şoför yeni koşulları görüp yeniden talep gönderir.</summary>
    Superseded = 5,

    /// <summary>UC-09 2a: işveren ilanı iptal etti.</summary>
    ListingCancelled = 6,
}

/// <summary>Bir ilan için şoför talebi veya işveren teklifi. Aynı şoför aynı ilan için tek kayıt alabilir.</summary>
public sealed class JobRequest : Entity
{
    private JobRequest(Guid id, Guid listingId, Guid driverId, JobRequestDirection direction, DateTimeOffset now, DateTimeOffset expiresAt)
        : base(id)
    {
        ListingId = listingId;
        DriverId = driverId;
        Direction = direction;
        Status = JobRequestStatus.Pending;
        CreatedAt = now;
        ExpiresAt = expiresAt;
    }

    private JobRequest()
    {
    }

    public Guid ListingId { get; private set; }

    public Guid DriverId { get; private set; }

    public JobRequestDirection Direction { get; private set; }

    public JobRequestStatus Status { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>UC-04 4a, UC-10 6a: karşı taraf bu zamana kadar yanıt vermezse talep düşer.</summary>
    public DateTimeOffset ExpiresAt { get; private set; }

    /// <summary>Bir şoförün aynı anda bekleyebilecek en fazla talep sayısı (UC-04, ekip kararı bekleniyor).</summary>
    public const int MaxPendingPerDriver = 5;

    /// <summary>
    /// Yanıt süresi yöne göre <see cref="Deadlines"/>'tan gelir (talep ve teklif için 2 saat).
    /// <paramref name="notAfter"/> verilirse (ör. yükleme aralığının sonu) talep en geç o an düşer.
    /// </summary>
    public static JobRequest Create(Guid listingId, Guid driverId, JobRequestDirection direction, DateTimeOffset now, DateTimeOffset? notAfter = null) =>
        new(Guid.NewGuid(), Guard.NotEmpty(listingId, "İlan"), Guard.NotEmpty(driverId, "Şoför"), direction, now, Deadline(direction, now, notAfter));

    /// <summary>Bekliyor ve süresi dolmamış.</summary>
    public bool IsOpen(DateTimeOffset now) => Status == JobRequestStatus.Pending && now <= ExpiresAt;

    /// <summary>Bekliyor görünüyor ama süresi geçmiş; okunurken düşürülür.</summary>
    public bool IsOverdue(DateTimeOffset now) => Status == JobRequestStatus.Pending && now > ExpiresAt;

    /// <summary>UC-04: süresi dolan veya geri çekilen talep aynı ilan için yeniden gönderilebilir; reddedilen gönderilemez.</summary>
    public void Reopen(DateTimeOffset now, DateTimeOffset? notAfter = null)
    {
        Guard.Against(Status is not (JobRequestStatus.Expired or JobRequestStatus.Withdrawn or JobRequestStatus.Superseded), "Bu talep yeniden gönderilemez.");
        Status = JobRequestStatus.Pending;
        CreatedAt = now;
        ExpiresAt = Deadline(Direction, now, notAfter);
    }

    /// <summary>
    /// UC-10: işveren, bu ilan için daha önce talebi kapanmış (süresi dolmuş, geri çekilmiş, reddedilmiş ya da ilan
    /// değiştiği için kapanmış) bir şoföre teklif gönderir. Aynı şoför ve ilan için tek kayıt tutulur.
    /// </summary>
    public void ReopenAsOffer(DateTimeOffset now, DateTimeOffset? notAfter = null)
    {
        Guard.Against(
            Status is JobRequestStatus.Pending or JobRequestStatus.Accepted or JobRequestStatus.ListingCancelled,
            "Bu şoföre şu an teklif gönderilemez.");
        Direction = JobRequestDirection.ShipperOffer;
        Status = JobRequestStatus.Pending;
        CreatedAt = now;
        ExpiresAt = Deadline(Direction, now, notAfter);
    }

    public void Accept(DateTimeOffset now)
    {
        Guard.InState(Status, JobRequestStatus.Pending, "kabul");
        Guard.Against(now > ExpiresAt, "Talebin süresi dolmuş.");
        Status = JobRequestStatus.Accepted;
    }

    public void Reject()
    {
        Guard.InState(Status, JobRequestStatus.Pending, "ret");
        Status = JobRequestStatus.Rejected;
    }

    public void Withdraw()
    {
        Guard.InState(Status, JobRequestStatus.Pending, "geri çekme");
        Status = JobRequestStatus.Withdrawn;
    }

    /// <summary>UC-09 adım 5: ilan değişti; bekleyen talep yeniden onay için kapanır.</summary>
    public void Supersede()
    {
        Guard.InState(Status, JobRequestStatus.Pending, "ilan değişikliği");
        Status = JobRequestStatus.Superseded;
    }

    /// <summary>UC-09 2a: ilan iptal edildi.</summary>
    public void CloseForCancelledListing()
    {
        Guard.InState(Status, JobRequestStatus.Pending, "ilan iptali");
        Status = JobRequestStatus.ListingCancelled;
    }

    public void Expire(DateTimeOffset now)
    {
        Guard.InState(Status, JobRequestStatus.Pending, "süre sonu");
        Guard.Against(now <= ExpiresAt, "Talebin süresi henüz dolmadı.");
        Status = JobRequestStatus.Expired;
    }

    private static DateTimeOffset Deadline(JobRequestDirection direction, DateTimeOffset now, DateTimeOffset? notAfter)
    {
        var validFor = direction == JobRequestDirection.DriverRequest ? Deadlines.DriverRequestResponse : Deadlines.ShipperOfferResponse;
        var deadline = now + validFor;
        if (notAfter is not { } latest)
        {
            return deadline;
        }

        Guard.Against(latest <= now, "Talep süresi geçmişte bitemez.");
        return latest < deadline ? latest : deadline;
    }
}
