using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Matching;

namespace Nakliye.Infrastructure.Scheduling;

/// <summary>"Deadlines" ayarları.</summary>
public sealed class DeadlineOptions
{
    public const string SectionName = "Deadlines";

    public int SweepIntervalSeconds { get; set; } = 60;

    /// <summary>Entegrasyon testleri süreleri kendisi işletir (zamanlamaya bağlı kalmasın).</summary>
    public bool SweepInBackground { get; set; } = true;
}

/// <summary>Süreye bağlı kuralları (<see cref="DeadlineSweeper"/>) dakikada bir işletir. Bir turdaki hata log'a yazılır.</summary>
public sealed partial class DeadlineWorker(IServiceScopeFactory scopes, DeadlineOptions options, ILogger<DeadlineWorker> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(Math.Max(5, options.SweepIntervalSeconds)));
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
            var result = await scope.ServiceProvider.GetRequiredService<DeadlineSweeper>().SweepAsync(stoppingToken);
            if (result.Expired + result.Settled > 0)
            {
                var expired = result.Expired;
                var settled = result.Settled;
                LogSwept(logger, expired, settled);
            }
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            LogFailed(logger, error);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Süre denetimi: {Expired} talep/teklif düştü, {Settled} teslim otomatik onaylandı.")]
    private static partial void LogSwept(ILogger logger, int expired, int settled);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Süre denetimi tamamlanamadı; sonraki turda yeniden denenecek.")]
    private static partial void LogFailed(ILogger logger, Exception error);
}
