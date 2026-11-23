using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Matching;

/// <summary>
/// Eşleşmiş işler: yalnızca işin şoförü ve işvereni görür (R2). Okunurken 48 saati dolmuş teslimler
/// otomatik onaylanır (UC-05 4b); zamanlanmış bir iş beklemeye gerek kalmaz.
/// </summary>
public sealed class JobService(
    IUserRepository users,
    ICompanyRepository companies,
    IVehicleRepository vehicles,
    IListingRepository listings,
    IJobRepository jobs,
    IPaymentService payments,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    private JobViewFactory Views => new(users, companies, vehicles, listings, jobs);

    public async Task<JobView> GetAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        if (job is null || (job.DriverId != userId && job.ShipperId != userId))
        {
            throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        }

        await SettleOverdueAsync([job], cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>Kullanıcının şoför ya da işveren olduğu işler, en yenisi önce.</summary>
    public async Task<IReadOnlyList<JobView>> ListMineAsync(Guid userId, CancellationToken cancellationToken)
    {
        var mine = await jobs.ListForUserAsync(userId, cancellationToken);
        await SettleOverdueAsync(mine, cancellationToken);
        var views = new List<JobView>(mine.Count);
        foreach (var job in mine)
        {
            views.Add(await Views.BuildAsync(job, cancellationToken));
        }

        return views;
    }

    private async Task SettleOverdueAsync(IReadOnlyList<Job> list, CancellationToken cancellationToken)
    {
        var settlement = new DeliverySettlement(jobs, payments, notifier);
        var now = clock.UtcNow;
        var changed = false;
        foreach (var job in list)
        {
            changed |= await settlement.SettleIfOverdueAsync(job, now, cancellationToken);
        }

        if (!changed)
        {
            return;
        }

        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            // Aynı anda arka plan servisi ya da işveren onayladı; ödeme bir kez yazıldı, okuma hata vermez (NFR-04).
        }
    }
}
