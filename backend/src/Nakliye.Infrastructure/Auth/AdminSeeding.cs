using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Admin;

namespace Nakliye.Infrastructure.Auth;

/// <summary>
/// "Admin:Phones" ayarındaki numaraları açılışta yönetici hesabı olarak oluşturur (UC-08 ön koşulu).
/// Sunucuda ortam değişkeniyle verilir: Admin__Phones__0=+905XXXXXXXXX.
/// </summary>
public static partial class AdminSeeding
{
    public const string PhonesKey = "Admin:Phones";

    public static async Task RunAsync(IServiceProvider services, IConfiguration configuration, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(services);
        var phones = configuration.GetSection(PhonesKey).Get<string[]>() ?? [];
        if (phones.Length == 0)
        {
            return;
        }

        using var scope = services.CreateScope();
        var provider = scope.ServiceProvider;
        var logger = provider.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(AdminSeeding));
        var conflicts = await provider.GetRequiredService<AdminProvisioning>().EnsureAdminsAsync(phones, cancellationToken);
        foreach (var phone in conflicts)
        {
            LogConflict(logger, LoggingSmsSender.Mask(phone));
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Phone} numarası şoför veya işveren olarak kayıtlı; yönetici yapılmadı.")]
    private static partial void LogConflict(ILogger logger, string phone);
}
