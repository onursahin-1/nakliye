using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

/// <summary>
/// Bir ilanın bir şoförle eşleşmesinden ödemenin aktarılmasına kadar süren iş.
/// Durum geçişleri tek bir tablodan yönetilir; böylece kurallar tek yerde durur
/// ve her metodun McCabe karmaşıklığı düşük kalır.
/// </summary>
public sealed class Job : Entity
{
    /// <summary>Platform payının üst sınırı. Komisyoncunun yaklaşık %10'unun altında kalmak ürünün vaadi.</summary>
    public const decimal MaxPlatformFeeRate = 0.10m;

    public const int MinDelayReasonLength = 5;

    public const int MaxDelayReasonLength = 300;

    /// <summary>UC-12 3a: tahmini varış en fazla bu kadar ileri olabilir.</summary>
    public static readonly TimeSpan MaxDelayAhead = TimeSpan.FromDays(7);

    private static readonly JobStatus[] BeforeDelivery = [JobStatus.Matched, JobStatus.Loaded, JobStatus.InTransit];

    private static readonly Dictionary<JobStatus, JobStatus[]> AllowedTransitions = new()
    {
        [JobStatus.Matched] = [JobStatus.Loaded, JobStatus.Cancelled],
        [JobStatus.Loaded] = [JobStatus.InTransit],
        [JobStatus.InTransit] = [JobStatus.Delivered],
        [JobStatus.Delivered] = [JobStatus.Completed, JobStatus.Disputed],
        [JobStatus.Disputed] = [JobStatus.Completed],
        [JobStatus.Completed] = [],
        [JobStatus.Cancelled] = [],
    };

    private Job(Guid id, Guid listingId, Guid driverId, Guid shipperId, decimal freight, decimal platformFee, DateTimeOffset matchedAt)
        : base(id)
    {
        ListingId = listingId;
        DriverId = driverId;
        ShipperId = shipperId;
        Freight = freight;
        PlatformFee = platformFee;
        Status = JobStatus.Matched;
        StatusChangedAt = matchedAt;
    }

    // EF Core için.
    private Job()
    {
    }

    public Guid ListingId { get; private set; }

    public Guid DriverId { get; private set; }

    public Guid ShipperId { get; private set; }

    /// <summary>İşverenin ödediği toplam navlun (TL).</summary>
    public decimal Freight { get; private set; }

    /// <summary>Platformun payı (TL), eşleşme anında sabitlenir.</summary>
    public decimal PlatformFee { get; private set; }

    /// <summary>Teslim onayından sonra şoföre geçecek tutar.</summary>
    public decimal DriverPayout => Freight - PlatformFee;

    public JobStatus Status { get; private set; }

    public DateTimeOffset StatusChangedAt { get; private set; }

    /// <summary>UC-12 adım 1: şoför yükleme noktasına vardığını bildirdi.</summary>
    public DateTimeOffset? ArrivedAtPickupAt { get; private set; }

    /// <summary>UC-12 3a: şoförün bildirdiği son tahmini varış (gecikme yoksa boş).</summary>
    public DateTimeOffset? EstimatedArrivalAt { get; private set; }

    public string? DelayReason { get; private set; }

    /// <summary>UC-04: işveren şoförü onayladığında iş oluşur.</summary>
    public static Job Match(Guid listingId, Guid driverId, Guid shipperId, decimal freight, decimal platformFeeRate, DateTimeOffset now)
    {
        if (freight <= 0)
        {
            throw new DomainException("Navlun sıfırdan büyük olmalı.");
        }

        if (platformFeeRate is < 0 or > MaxPlatformFeeRate)
        {
            throw new DomainException($"Platform payı oranı 0 ile {MaxPlatformFeeRate:P0} arasında olmalı.");
        }

        if (driverId == shipperId)
        {
            throw new DomainException("Şoför ve işveren aynı kullanıcı olamaz.");
        }

        var platformFee = decimal.Round(freight * platformFeeRate, 2, MidpointRounding.AwayFromZero);
        return new Job(Guid.NewGuid(), listingId, driverId, shipperId, freight, platformFee, now);
    }

    /// <summary>UC-12 adım 1: "Yükleme noktasındayım". Yüklemeden önce ve bir kez bildirilir.</summary>
    public void ArriveAtPickup(DateTimeOffset now)
    {
        Guard.Against(Status != JobStatus.Matched, "Yükleme noktasına varış yalnızca yüklemeden önce bildirilir.");
        Guard.Against(ArrivedAtPickupAt is not null, "Yükleme noktasına varış zaten bildirildi.");
        ArrivedAtPickupAt = now.ToUniversalTime();
    }

    /// <summary>UC-12 3a: şoför gecikmeyi tahmini varış saati ve nedeniyle bildirir; son bildirim geçerlidir.</summary>
    public void ReportDelay(DateTimeOffset estimatedArrival, string reason, DateTimeOffset now)
    {
        Guard.Against(!BeforeDelivery.Contains(Status), "Gecikme yalnızca teslimden önce bildirilir.");
        Guard.Against(estimatedArrival <= now, "Tahmini varış ileri bir saat olmalı.");
        Guard.Against(estimatedArrival > now + MaxDelayAhead, "Tahmini varış en fazla 7 gün sonrası olabilir.");
        var text = Guard.NotBlank(reason, "Gecikme nedeni", MaxDelayReasonLength);
        Guard.Against(text.Length < MinDelayReasonLength, $"Gecikme nedeni en az {MinDelayReasonLength} karakter olmalı.");
        // Npgsql timestamptz'ye yalnızca UTC yazar; istemci +03:00 gönderebilir (H16).
        EstimatedArrivalAt = estimatedArrival.ToUniversalTime();
        DelayReason = text;
    }

    /// <summary>Teslimden önceki bir durumda mı (gecikme bildirilebilir mi)?</summary>
    public bool IsBeforeDelivery => BeforeDelivery.Contains(Status);

    public void MarkLoaded(DateTimeOffset now) => TransitionTo(JobStatus.Loaded, now);

    public void StartTransit(DateTimeOffset now) => TransitionTo(JobStatus.InTransit, now);

    public void MarkDelivered(DateTimeOffset now) => TransitionTo(JobStatus.Delivered, now);

    /// <summary>UC-05: işveren teslimi onaylar.</summary>
    public void ConfirmDelivery(DateTimeOffset now) => TransitionTo(JobStatus.Completed, now);

    /// <summary>UC-14: taraflardan biri teslimde itiraz açar.</summary>
    public void OpenDispute(DateTimeOffset now) => TransitionTo(JobStatus.Disputed, now);

    /// <summary>UC-14: yönetici itirazı sonuçlandırır.</summary>
    public void ResolveDispute(DateTimeOffset now) => TransitionTo(JobStatus.Completed, now);

    public void Cancel(DateTimeOffset now) => TransitionTo(JobStatus.Cancelled, now);

    public bool CanTransitionTo(JobStatus next) => AllowedTransitions[Status].Contains(next);

    /// <summary>UC-05 4b: teslim edildiyse işverenin onay süresinin bittiği an; değilse null.</summary>
    public DateTimeOffset? AutoConfirmAt => Status == JobStatus.Delivered ? StatusChangedAt + Deadlines.DeliveryAutoConfirm : null;

    /// <summary>UC-05 4b: işveren 48 saat içinde yanıt vermediyse teslim onaylanmış sayılır.</summary>
    public bool IsAutoConfirmDue(DateTimeOffset now) => AutoConfirmAt is { } due && now >= due;

    private void TransitionTo(JobStatus next, DateTimeOffset now)
    {
        if (!CanTransitionTo(next))
        {
            throw new DomainException($"İş '{Status}' durumundan '{next}' durumuna geçemez.");
        }

        Status = next;
        StatusChangedAt = now;
    }
}
