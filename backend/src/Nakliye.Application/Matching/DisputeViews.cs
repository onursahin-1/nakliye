using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Matching;

/// <summary>Bir itiraz kararında şoföre geçen ve işverene iade edilen tutar.</summary>
public sealed record DisputeSplit(decimal DriverAmount, decimal ShipperRefund);

/// <summary>UC-14 tutar kuralları ve itirazın ekrandaki görünümü.</summary>
public static class DisputeViews
{
    /// <summary>
    /// Ekip kararı bekleyen varsayılanlar:
    /// tamamı şoföre → platform payı düşülmüş tutar şoföre;
    /// kısmi → girilen tutar şoföre, şoför payının kalanı işverene (platform payı alınır);
    /// iade → navlunun tamamı işverene (hizmet verilmediği için platform payı alınmaz).
    /// </summary>
    public static DisputeSplit Split(Job job, DisputeDecision decision, decimal? driverAmount)
    {
        ArgumentNullException.ThrowIfNull(job);
        return decision switch
        {
            DisputeDecision.FullPaymentToDriver => new DisputeSplit(job.DriverPayout, 0),
            DisputeDecision.RefundToShipper => new DisputeSplit(0, job.Freight),
            _ => new DisputeSplit(driverAmount ?? 0, job.DriverPayout - (driverAmount ?? 0)),
        };
    }

    /// <summary>Karşı taraf itiraza yanıt verdi mi: işin itirazdayken karşı taraftan gelen kayıt.</summary>
    public static bool Responded(Job job, Dispute dispute, IReadOnlyList<JobStatusEvent> events)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(dispute);
        ArgumentNullException.ThrowIfNull(events);
        var other = CounterpartyOf(job, dispute);
        return events.Any(item => item.Status == JobStatus.Disputed && item.ActorId == other);
    }

    public static Guid CounterpartyOf(Job job, Dispute dispute)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(dispute);
        return dispute.OpenedBy == job.DriverId ? job.ShipperId : job.DriverId;
    }

    public static DisputeView? ViewOf(Job job, Dispute? dispute, IReadOnlyList<JobStatusEvent> events)
    {
        ArgumentNullException.ThrowIfNull(job);
        if (dispute is null)
        {
            return null;
        }

        var split = dispute.Decision is { } decision ? Split(job, decision, dispute.DriverAmount) : null;
        return new DisputeView(
            dispute.Reason,
            dispute.Description,
            dispute.OpenedBy == job.DriverId ? "driver" : "shipper",
            dispute.OpenedAt,
            dispute.OpenedAt + Deadlines.DisputeResponse,
            Responded(job, dispute, events),
            dispute.Status,
            dispute.Decision,
            split?.DriverAmount,
            split?.ShipperRefund,
            dispute.DecidedAt);
    }
}
