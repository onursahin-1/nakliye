using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Notifications;

namespace Nakliye.Infrastructure.Realtime;

/// <summary>
/// Kayıttan sonra (post-commit) anlık sinyal: kaydedilen her yeni bildirim sahibine, her yeni mesaj alıcısına
/// <see cref="IRealtimeSignal"/> ile iletilir. Kayıt bir veritabanı işleminin (transaction) içindeyse sinyal işlem
/// commit edilince gider; geri alınırsa hiç gitmez. Böylece istemci sinyali alıp yeniden sorduğunda kaydı görür.
/// </summary>
public sealed partial class RealtimeSignalInterceptor(IRealtimeSignal signal, ILogger<RealtimeSignalInterceptor> logger)
    : SaveChangesInterceptor, IDbTransactionInterceptor
{
    private readonly List<RealtimeEvent> pending = [];

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(eventData);
        if (eventData.Context is { } context)
        {
            pending.AddRange(Collect(context));
        }

        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    public override async ValueTask<int> SavedChangesAsync(
        SaveChangesCompletedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(eventData);
        if (eventData.Context?.Database.CurrentTransaction is null)
        {
            await FlushAsync(cancellationToken);
        }

        return await base.SavedChangesAsync(eventData, result, cancellationToken);
    }

    public override Task SaveChangesFailedAsync(DbContextErrorEventData eventData, CancellationToken cancellationToken = default)
    {
        pending.Clear();
        return base.SaveChangesFailedAsync(eventData, cancellationToken);
    }

    public Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData, CancellationToken cancellationToken = default) =>
        FlushAsync(cancellationToken);

    public Task TransactionRolledBackAsync(DbTransaction transaction, TransactionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        pending.Clear();
        return Task.CompletedTask;
    }

    /// <summary>Kaydedilmek üzere eklenen bildirimler ve mesajlar; mesajın alıcısı işin karşı tarafıdır.</summary>
    internal static IEnumerable<RealtimeEvent> Collect(DbContext context)
    {
        var tracker = context.ChangeTracker;
        foreach (var entry in tracker.Entries<Notification>().Where(added => added.State == EntityState.Added))
        {
            yield return new RealtimeEvent(entry.Entity.UserId, RealtimeEventKind.Notification, entry.Entity.JobId);
        }

        foreach (var entry in tracker.Entries<Message>().Where(added => added.State == EntityState.Added))
        {
            var message = entry.Entity;
            var job = tracker.Entries<Job>().Select(item => item.Entity).FirstOrDefault(item => item.Id == message.JobId);
            if (job is not null)
            {
                var recipient = message.SenderId == job.DriverId ? job.ShipperId : job.DriverId;
                yield return new RealtimeEvent(recipient, RealtimeEventKind.Message, message.JobId);
            }
        }
    }

    private async Task FlushAsync(CancellationToken cancellationToken)
    {
        if (pending.Count == 0)
        {
            return;
        }

        var events = pending.Distinct().ToList();
        pending.Clear();
        try
        {
            await signal.SendAsync(events, cancellationToken);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            LogFailed(logger, error);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Anlık sinyal gönderilemedi; istemciler yoklamayla güncellenecek.")]
    private static partial void LogFailed(ILogger logger, Exception error);
}
