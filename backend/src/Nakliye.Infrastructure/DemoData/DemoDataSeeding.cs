using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>
/// Elle test için örnek veri: "DemoData:Enabled" açıksa ve ortam Development ise açılışta bir kez yüklenir.
/// Docker'da <c>.env</c> → <c>SEED_DEMO_DATA=true</c>. Başka ortamda bayrak açık olsa da çalışmaz (log'a uyarı düşer).
/// Ayrıntı: docs/ornek-veri.md.
/// </summary>
public static partial class DemoDataSeeding
{
    public const string EnabledKey = "DemoData:Enabled";

    public static async Task RunAsync(IServiceProvider services, IConfiguration configuration, IHostEnvironment environment, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(environment);
        if (!configuration.GetValue<bool>(EnabledKey))
        {
            return;
        }

        using var scope = services.CreateScope();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(DemoDataSeeding));
        if (!environment.IsDevelopment())
        {
            LogRefused(logger, environment.EnvironmentName);
            return;
        }

        var seeder = ActivatorUtilities.CreateInstance<DemoDataSeeder>(scope.ServiceProvider);
        var result = await seeder.SeedAsync(cancellationToken);
        if (result.Seeded)
        {
            LogSeeded(logger, result.Users, result.Listings, result.Jobs);
        }
        else
        {
            LogSkipped(logger);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Örnek veri yalnızca Development ortamında yüklenir; {Environment} ortamında atlandı.")]
    private static partial void LogRefused(ILogger logger, string environment);

    [LoggerMessage(Level = LogLevel.Information, Message = "Örnek veri yüklendi: {Users} kullanıcı, {Listings} ilan, {Jobs} iş. Giriş numaraları: docs/ornek-veri.md")]
    private static partial void LogSeeded(ILogger logger, int users, int listings, int jobs);

    [LoggerMessage(Level = LogLevel.Information, Message = "Örnek veri zaten yüklü; atlandı. Sıfırdan yüklemek için: docker compose down -v")]
    private static partial void LogSkipped(ILogger logger);
}
