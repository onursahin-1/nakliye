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

    /// <summary>Yanıt süresi yöne göre <see cref="Deadlines"/>'tan gelir (talep ve teklif için 2 saat).</summary>
    public static JobRequest Create(Guid listingId, Guid driverId, JobRequestDirection direction, DateTimeOffset now)
    {
        var validFor = direction == JobRequestDirection.DriverRequest ? Deadlines.DriverRequestResponse : Deadlines.ShipperOfferResponse;
        return new JobRequest(Guid.NewGuid(), Guard.NotEmpty(listingId, "İlan"), Guard.NotEmpty(driverId, "Şoför"), direction, now, now + validFor);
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

    public void Expire(DateTimeOffset now)
    {
        Guard.InState(Status, JobRequestStatus.Pending, "süre sonu");
        Guard.Against(now <= ExpiresAt, "Talebin süresi henüz dolmadı.");
        Status = JobRequestStatus.Expired;
    }
}
