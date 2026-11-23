using Nakliye.Domain.Notifications;

namespace Nakliye.Application.Abstractions;

/// <summary>FR-16 bildirim kutusu ve gönderim kuyruğu.</summary>
public interface INotificationRepository
{
    void Add(Notification notification);

    Task<Notification?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Kullanıcının bildirimleri, en yenisi önce.</summary>
    Task<IReadOnlyList<Notification>> ListForUserAsync(Guid userId, int limit, CancellationToken cancellationToken);

    Task<IReadOnlyList<Notification>> ListUnreadAsync(Guid userId, CancellationToken cancellationToken);

    Task<int> CountUnreadAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Kullanıcının bu iş için bu türde okunmamış bildirimi var mı (aynı yazışma için bildirim yığılmasın).</summary>
    Task<bool> HasUnreadAsync(Guid userId, NotificationKind kind, Guid jobId, CancellationToken cancellationToken);

    /// <summary>Telefona gönderimi henüz denenmemiş bildirimler, en eskisi önce.</summary>
    Task<IReadOnlyList<Notification>> ListUnpushedAsync(int limit, CancellationToken cancellationToken);
}

/// <summary>Kullanıcıların anlık bildirim alacağı cihazlar.</summary>
public interface IPushDeviceRepository
{
    Task<PushDevice?> FindByTokenAsync(string token, CancellationToken cancellationToken);

    Task<IReadOnlyList<PushDevice>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);

    void Add(PushDevice device);

    void Remove(PushDevice device);
}

/// <summary>Telefona gidecek tek bir anlık bildirim.</summary>
/// <param name="Data">Uygulamanın dokununca açacağı ekran için: kind, notificationId, jobId, listingId.</param>
public sealed record PushMessage(string Token, string Title, string Body, IReadOnlyDictionary<string, string> Data);

/// <param name="UnregisteredTokens">Sağlayıcının "cihaz artık kayıtlı değil" dediği token'lar; silinirler.</param>
public sealed record PushSendResult(IReadOnlyList<string> UnregisteredTokens);

/// <summary>
/// Anlık bildirim sağlayıcısı (NFR-08). Varsayılan uygulama Expo Push Service (Android FCM, iOS APNs);
/// sağlayıcı değişirse (ör. OneSignal) yalnızca Infrastructure'daki sınıf değişir.
/// </summary>
public interface IPushSender
{
    Task<PushSendResult> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken);
}
