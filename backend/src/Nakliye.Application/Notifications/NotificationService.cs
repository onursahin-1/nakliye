using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Notifications;

namespace Nakliye.Application.Notifications;

/// <summary>FR-16: uygulama içi bildirim kutusu ve telefonun anlık bildirim kaydı.</summary>
public sealed class NotificationService(
    INotificationRepository notifications,
    IPushDeviceRepository devices,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Kutuda gösterilen en fazla bildirim sayısı.</summary>
    public const int InboxSize = 50;

    public async Task<NotificationInbox> GetInboxAsync(Guid userId, CancellationToken cancellationToken)
    {
        var items = await notifications.ListForUserAsync(userId, InboxSize, cancellationToken);
        var unread = await notifications.CountUnreadAsync(userId, cancellationToken);
        return new NotificationInbox(unread, items.Select(ToView).ToList());
    }

    /// <summary>Bildirime dokunuldu. Başkasının bildirimi "bulunamadı" döner (R2).</summary>
    public async Task MarkReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken)
    {
        var notification = await notifications.FindAsync(notificationId, cancellationToken);
        if (notification is null || notification.UserId != userId)
        {
            throw new AppException(AppErrorCode.NotFound, "Bildirim bulunamadı.");
        }

        notification.MarkRead(clock.UtcNow);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task MarkAllReadAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        foreach (var notification in await notifications.ListUnreadAsync(userId, cancellationToken))
        {
            notification.MarkRead(now);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Telefonun Expo push token'ını kaydeder. Token başka bir hesaba kayıtlıysa (aynı telefonda hesap değişti)
    /// yeni hesaba taşınır; önceki hesabın bildirimleri bu telefona artık gitmez.
    /// </summary>
    public async Task RegisterDeviceAsync(Guid userId, PushTokenInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        if (!PushDevice.IsValidToken(input.Token))
        {
            throw new AppException(AppErrorCode.Validation, "Bildirim token'ı geçersiz.");
        }

        var token = PushDevice.Normalize(input.Token);
        var existing = await devices.FindByTokenAsync(token, cancellationToken);
        if (existing is null)
        {
            devices.Add(PushDevice.Register(userId, token, clock.UtcNow));
        }
        else if (existing.UserId != userId)
        {
            existing.TransferTo(userId, clock.UtcNow);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    /// <summary>Çıkışta: bu telefona artık bildirim gitmez. Token yoksa ya da başkasınınsa bir şey yapılmaz.</summary>
    public async Task UnregisterDeviceAsync(Guid userId, PushTokenInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        if (!PushDevice.IsValidToken(input.Token))
        {
            return;
        }

        var existing = await devices.FindByTokenAsync(PushDevice.Normalize(input.Token), cancellationToken);
        if (existing is not null && existing.UserId == userId)
        {
            devices.Remove(existing);
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
    }

    private static NotificationView ToView(Notification item) =>
        new(item.Id, item.Kind, item.Title, item.Body, item.JobId, item.ListingId, item.CreatedAt, item.ReadAt);
}
