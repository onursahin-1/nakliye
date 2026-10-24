using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

public enum DisputeReason
{
    MissingOrDamaged = 0,
    Delay = 1,
    PaymentDisagreement = 2,
    Other = 3,
}

public enum DisputeStatus
{
    Open = 0,
    Resolved = 1,
    Withdrawn = 2,
}

public enum DisputeDecision
{
    FullPaymentToDriver = 0,
    PartialPayment = 1,
    RefundToShipper = 2,
}

/// <summary>Teslimde anlaşmazlık (UC-14). Bir işe en fazla bir itiraz açılır.</summary>
public sealed class Dispute : Entity
{
    private Dispute(Guid id, Guid jobId, Guid openedBy, DisputeReason reason, string description, DateTimeOffset now)
        : base(id)
    {
        JobId = jobId;
        OpenedBy = openedBy;
        Reason = reason;
        Description = description;
        Status = DisputeStatus.Open;
        OpenedAt = now;
    }

    private Dispute()
    {
    }

    public Guid JobId { get; private set; }

    public Guid OpenedBy { get; private set; }

    public DisputeReason Reason { get; private set; }

    public string Description { get; private set; } = string.Empty;

    public DisputeStatus Status { get; private set; }

    public DateTimeOffset OpenedAt { get; private set; }

    public DisputeDecision? Decision { get; private set; }

    /// <summary>Kısmi ödemede şoföre geçecek tutar.</summary>
    public decimal? DriverAmount { get; private set; }

    public Guid? DecidedBy { get; private set; }

    public DateTimeOffset? DecidedAt { get; private set; }

    /// <summary>UC-14 adım 1–3: iş "teslim edildi" durumundayken açılır ve işi itiraza taşır.</summary>
    public static Dispute Open(Job job, Guid openedBy, DisputeReason reason, string description, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(job);
        Guard.Against(openedBy != job.DriverId && openedBy != job.ShipperId, "Yalnızca işin tarafları itiraz açabilir.");
        var text = Guard.NotBlank(description, "Açıklama", 2000);
        job.OpenDispute(now);
        return new Dispute(Guid.NewGuid(), job.Id, openedBy, reason, text, now);
    }

    /// <summary>UC-14 adım 6: yönetici kararı.</summary>
    public void Resolve(DisputeDecision decision, decimal? driverAmount, Guid adminId, DateTimeOffset now)
    {
        Guard.InState(Status, DisputeStatus.Open, "karar");
        Guard.Against(decision == DisputeDecision.PartialPayment && driverAmount is not > 0, "Kısmi ödemede şoföre geçecek tutar girilmeli.");
        Decision = decision;
        DriverAmount = decision == DisputeDecision.PartialPayment ? driverAmount : null;
        DecidedBy = Guard.NotEmpty(adminId, "Yönetici");
        DecidedAt = now;
        Status = DisputeStatus.Resolved;
    }

    /// <summary>UC-14 2a: taraflar anlaşır, itiraz geri çekilir.</summary>
    public void Withdraw(Guid userId, DateTimeOffset now)
    {
        Guard.InState(Status, DisputeStatus.Open, "geri çekme");
        Guard.Against(userId != OpenedBy, "İtirazı yalnızca açan taraf geri çekebilir.");
        Status = DisputeStatus.Withdrawn;
        DecidedAt = now;
    }
}
