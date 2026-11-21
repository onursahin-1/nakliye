using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Notifications;

namespace Nakliye.Infrastructure.Notifications;

/// <summary>
/// Gönderim kuyruğunu (outbox) birkaç saniyede bir boşaltır. Bir turdaki hata log'a yazılır ve sonraki tur yeniden
/// dener; API istekleri bundan etkilenmez.
/// </summary>
public sealed partial class PushDispatchWorker(IServiceScopeFactory scopes, PushOptions options, ILogger<PushDispatchWorker> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(Math.Max(1, options.IntervalSeconds)));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await RunOnceAsync(stoppingToken);
        }
    }

    private async Task RunOnceAsync(CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var dispatcher = scope.ServiceProvider.GetRequiredService<PushDispatcher>();
            // Kuyrukta bir partiden fazlası varsa hemen devam edilir.
            int processed;
            do
            {
                processed = await dispatcher.DispatchAsync(stoppingToken);
            }
            while (processed >= PushDispatcher.BatchSize);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            LogFailed(logger, error);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Anlık bildirim gönderilemedi; sonraki turda yeniden denenecek.")]
    private static partial void LogFailed(ILogger logger, Exception error);
}
