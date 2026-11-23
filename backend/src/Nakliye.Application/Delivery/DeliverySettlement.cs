using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Delivery;

/// <summary>UC-05 adım 5: teslim onaylanınca platform payı ayrılır, kalan tutar emanetten şoföre aktarılır.</summary>
internal sealed class DeliverySettlement(IJobRepository jobs, IPaymentService payments, Notifier notifier)
{
    public const string AutoConfirmNote = "İşveren 48 saat içinde yanıt vermediği için teslim otomatik onaylandı.";

    public async Task ConfirmAsync(Job job, Guid actorId, string? note, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hold = await jobs.FindPaymentAsync(job.Id, PaymentType.Hold, cancellationToken)
            ?? throw new AppException(AppErrorCode.Conflict, "Bu işin emanet kaydı bulunamadı.");
        job.ConfirmDelivery(now);
        jobs.AddEvent(JobStatusEvent.Record(job, actorId, note: note));
        await payments.ReleaseAsync(hold.Reference, job.DriverPayout, cancellationToken);
        jobs.AddPayment(Payment.Record(job.Id, PaymentType.Release, job.DriverPayout, hold.Reference, now));
        notifier.Settled(job, job.DriverPayout);
    }

    /// <summary>UC-05 4b: süresi dolan teslim, işveren adına not düşülerek onaylanır. Onaylandıysa true.</summary>
    public async Task<bool> SettleIfOverdueAsync(Job job, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (!job.IsAutoConfirmDue(now))
        {
            return false;
        }

        await ConfirmAsync(job, job.ShipperId, AutoConfirmNote, now, cancellationToken);
        return true;
    }
}
