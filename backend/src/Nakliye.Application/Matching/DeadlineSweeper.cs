using Nakliye.Application.Abstractions;
using Nakliye.Application.Delivery;
using Nakliye.Application.Notifications;

namespace Nakliye.Application.Matching;

/// <param name="Expired">Süresi dolduğu için düşürülen talep ve teklif sayısı.</param>
/// <param name="Settled">48 saat dolduğu için onaylanıp ödemesi aktarılan iş sayısı.</param>
public sealed record SweepResult(int Expired, int Settled);

/// <summary>
/// Süreye bağlı kuralları, kimse ekranı açmasa da işletir (Infrastructure'daki arka plan servisi dakikada bir çağırır):
/// <list type="bullet">
/// <item>UC-04 4a: işveren talebe süresinde yanıt vermezse talep düşer, şoföre bildirilir.</item>
/// <item>UC-10 6a: şoför teklife süresinde yanıt vermezse teklif düşer, işverene bildirilir.</item>
/// <item>UC-05 4b: işveren teslimi 48 saatte onaylamaz ya da itiraz etmezse teslim onaylanır, ödeme şoföre geçer.</item>
/// </list>
/// Ekranlar okunurken yapılan düşürme ve onay yerinde kalır; bu servis onları beklemeden işletir.
/// </summary>
public sealed class DeadlineSweeper(
    IJobRequestRepository requests,
    IListingRepository listings,
    IJobRepository jobs,
    IPaymentService payments,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    public const int BatchSize = 100;

    public async Task<SweepResult> SweepAsync(CancellationToken cancellationToken)
    {
        var expired = await ExpireRequestsAsync(cancellationToken);
        var settled = await SettleDeliveriesAsync(cancellationToken);
        return new SweepResult(expired, settled);
    }

    private async Task<int> ExpireRequestsAsync(CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var overdue = await requests.ListOverdueAsync(now, BatchSize, cancellationToken);
        if (overdue.Count == 0)
        {
            return 0;
        }

        var owners = (await listings.ListByIdsAsync(overdue.Select(request => request.ListingId).Distinct().ToList(), cancellationToken))
            .ToDictionary(listing => listing.Id);
        foreach (var request in overdue)
        {
            request.Expire(now);
            if (owners.TryGetValue(request.ListingId, out var listing))
            {
                notifier.RequestExpired(request, listing);
            }
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return overdue.Count;
    }

    /// <summary>
    /// Her iş ayrı kaydedilir. Aynı anda işveren de onaylarsa tekil indeks ikinci ödemeyi reddeder (NFR-04); o zaman
    /// bu tur durur, iş artık "teslim edildi" olmadığı için sonraki turda listeye gelmez.
    /// </summary>
    private async Task<int> SettleDeliveriesAsync(CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var settlement = new DeliverySettlement(jobs, payments, notifier);
        var settled = 0;
        foreach (var job in await jobs.ListAutoConfirmDueAsync(now, BatchSize, cancellationToken))
        {
            if (await settlement.SettleIfOverdueAsync(job, now, cancellationToken))
            {
                await unitOfWork.SaveChangesAsync(cancellationToken);
                settled++;
            }
        }

        return settled;
    }
}
