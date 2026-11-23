using Nakliye.Application.Abstractions;
using Nakliye.Domain.Notifications;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeNotificationRepository : INotificationRepository
{
    public List<Notification> Items { get; } = [];

    public void Add(Notification notification) => Items.Add(notification);

    public Task<Notification?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(n => n.Id == id));

    public Task<IReadOnlyList<Notification>> ListForUserAsync(Guid userId, int limit, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Notification>>(Items.Where(n => n.UserId == userId).OrderByDescending(n => n.CreatedAt).Take(limit).ToList());

    public Task<IReadOnlyList<Notification>> ListUnreadAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Notification>>(Items.Where(n => n.UserId == userId && n.ReadAt is null).ToList());

    public Task<int> CountUnreadAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Count(n => n.UserId == userId && n.ReadAt is null));

    public Task<bool> HasUnreadAsync(Guid userId, NotificationKind kind, Guid jobId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Any(n => n.UserId == userId && n.Kind == kind && n.JobId == jobId && n.ReadAt is null));

    public Task<IReadOnlyList<Notification>> ListUnpushedAsync(int limit, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Notification>>(Items.Where(n => n.PushedAt is null).OrderBy(n => n.CreatedAt).Take(limit).ToList());

    /// <summary>Kullanıcıya giden bildirim türleri, eklenme sırasıyla.</summary>
    public IReadOnlyList<NotificationKind> KindsFor(Guid userId) =>
        Items.Where(n => n.UserId == userId).Select(n => n.Kind).ToList();
}

internal sealed class FakePushDeviceRepository : IPushDeviceRepository
{
    public List<PushDevice> Items { get; } = [];

    public Task<PushDevice?> FindByTokenAsync(string token, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(d => d.Token == token));

    public Task<IReadOnlyList<PushDevice>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PushDevice>>(Items.Where(d => userIds.Contains(d.UserId)).ToList());

    public void Add(PushDevice device) => Items.Add(device);

    public void Remove(PushDevice device) => Items.Remove(device);
}

/// <summary>Gönderilenleri kaydeder; istenirse hata fırlatır ya da bazı token'ları "kayıtsız" döner.</summary>
internal sealed class CapturingPushSender : IPushSender
{
    public List<PushMessage> Sent { get; } = [];

    public bool Fail { get; set; }

    public HashSet<string> Unregistered { get; } = [];

    public Task<PushSendResult> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        if (Fail)
        {
            throw new HttpRequestException("Sağlayıcıya ulaşılamadı.");
        }

        Sent.AddRange(messages);
        return Task.FromResult(new PushSendResult(messages.Select(m => m.Token).Where(Unregistered.Contains).ToList()));
    }
}
