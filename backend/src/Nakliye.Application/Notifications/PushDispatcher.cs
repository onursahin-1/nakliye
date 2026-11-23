using System.Globalization;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Notifications;

namespace Nakliye.Application.Notifications;

/// <summary>
/// Gönderim kuyruğu (outbox): kaydedilmiş ama telefona gönderilmemiş bildirimleri sağlayıcıya iletir.
/// Infrastructure'daki arka plan servisi birkaç saniyede bir çağırır. Sağlayıcıya ulaşılamazsa bildirimler kuyrukta kalır
/// ve sonraki turda yeniden denenir; bir saatten eski bildirim artık telefona gönderilmez (yalnızca kutuda görünür).
/// </summary>
public sealed class PushDispatcher(
    INotificationRepository notifications,
    IPushDeviceRepository devices,
    IPushSender sender,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    public const int BatchSize = 100;

    public static readonly TimeSpan MaxAge = TimeSpan.FromHours(1);

    /// <returns>Kuyruktan alınan bildirim sayısı; <see cref="BatchSize"/> ise kuyrukta daha fazlası olabilir.</returns>
    public async Task<int> DispatchAsync(CancellationToken cancellationToken)
    {
        var pending = await notifications.ListUnpushedAsync(BatchSize, cancellationToken);
        if (pending.Count == 0)
        {
            return 0;
        }

        var now = clock.UtcNow;
        var fresh = pending.Where(item => now - item.CreatedAt <= MaxAge).ToList();
        var owners = fresh.Select(item => item.UserId).Distinct().ToList();
        var byUser = (await devices.ListForUsersAsync(owners, cancellationToken)).ToLookup(device => device.UserId);
        var messages = fresh
            .SelectMany(item => byUser[item.UserId].Select(device => ToMessage(device, item)))
            .ToList();

        if (messages.Count > 0)
        {
            // Hata fırlarsa hiçbiri işaretlenmez; sonraki turda yeniden denenir.
            var result = await sender.SendAsync(messages, cancellationToken);
            await ForgetAsync(result.UnregisteredTokens, cancellationToken);
        }

        foreach (var item in pending)
        {
            item.MarkPushed(now);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return pending.Count;
    }

    /// <summary>Uygulaması silinmiş ya da bildirimi kapatılmış cihazlar.</summary>
    private async Task ForgetAsync(IReadOnlyList<string> tokens, CancellationToken cancellationToken)
    {
        foreach (var token in tokens.Distinct())
        {
            if (await devices.FindByTokenAsync(token, cancellationToken) is { } device)
            {
                devices.Remove(device);
            }
        }
    }

    private static PushMessage ToMessage(PushDevice device, Notification item)
    {
        var data = new Dictionary<string, string>
        {
            ["notificationId"] = item.Id.ToString("D", CultureInfo.InvariantCulture),
            ["kind"] = JsonName(item.Kind),
        };
        if (item.JobId is { } jobId)
        {
            data["jobId"] = jobId.ToString("D", CultureInfo.InvariantCulture);
        }

        if (item.ListingId is { } listingId)
        {
            data["listingId"] = listingId.ToString("D", CultureInfo.InvariantCulture);
        }

        return new PushMessage(device.Token, item.Title, item.Body, data);
    }

    /// <summary>API'deki JSON adlarıyla aynı: ListingMatch → listingMatch.</summary>
    internal static string JsonName(NotificationKind kind)
    {
        var name = kind.ToString();
        return char.ToLower(name[0], CultureInfo.InvariantCulture) + name[1..];
    }
}
