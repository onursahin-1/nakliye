using Nakliye.Domain.Notifications;

namespace Nakliye.Application.Notifications;

public sealed record NotificationView(
    Guid Id,
    NotificationKind Kind,
    string Title,
    string Body,
    Guid? JobId,
    Guid? ListingId,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ReadAt);

/// <summary>Bildirim kutusu: okunmamış sayısı (rozet) ve son bildirimler.</summary>
public sealed record NotificationInbox(int Unread, IReadOnlyList<NotificationView> Items);

public sealed record PushTokenInput(string Token);
