using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Delivery;

/// <summary>
/// UC-05 adım 5: teslim onaylanınca platform payı ayrılır, kalan tutar emanetten şoföre aktarılır.
/// Önce iş "tamamlandı" olarak kaydedilir, para ancak ondan sonra hareket eder; hepsi tek veritabanı işlemindedir.
/// Aynı anda açılan itiraz ya da ikinci onay iş satırında çakışır (xmin) ve para hareket etmeden düşer (NFR-04).
/// </summary>
internal sealed class DeliverySettlement(IJobRepository jobs, IPaymentService payments, Notifier notifier, IUnitOfWork unitOfWork)
{
    public const string AutoConfirmNote = "İşveren 48 saat içinde yanıt vermediği için teslim otomatik onaylandı.";

    /// <summary>
    /// İşi tamamlar, ödemeyi aktarır ve kaydeder. Bekleyen başka değişiklikler (ör. itirazın geri çekilmesi) de aynı
    /// işlemde kaydedilir. Eşzamanlı bir değişiklikle çakışırsa <see cref="AppException"/> (Conflict) fırlatır.
    /// </summary>
    public async Task ConfirmAsync(Job job, Guid actorId, string? note, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hold = await jobs.FindPaymentAsync(job.Id, PaymentType.Hold, cancellationToken)
            ?? throw new AppException(AppErrorCode.Conflict, "Bu işin emanet kaydı bulunamadı.");
        job.ConfirmDelivery(now);
        jobs.AddEvent(JobStatusEvent.Record(job, actorId, note: note));
        await unitOfWork.ExecuteInTransactionAsync(
            async token =>
            {
                await unitOfWork.SaveChangesAsync(token);
                await payments.ReleaseAsync(hold.Reference, job.DriverPayout, token);
                jobs.AddPayment(Payment.Record(job.Id, PaymentType.Release, job.DriverPayout, hold.Reference, now));
                notifier.Settled(job, job.DriverPayout);
                await unitOfWork.SaveChangesAsync(token);
            },
            cancellationToken);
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
