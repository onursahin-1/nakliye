using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

/// <summary>Eşleşen taraflar arasındaki yazışma (UC-13). Her mesaj bir işe bağlıdır.</summary>
public sealed class Message : Entity
{
    public const int MaxLength = 2000;

    private Message(Guid id, Guid jobId, Guid senderId, string body, string? photoKey, DateTimeOffset now)
        : base(id)
    {
        JobId = jobId;
        SenderId = senderId;
        Body = body;
        PhotoKey = photoKey;
        SentAt = now;
    }

    private Message()
    {
    }

    public Guid JobId { get; private set; }

    public Guid SenderId { get; private set; }

    public string Body { get; private set; } = string.Empty;

    public string? PhotoKey { get; private set; }

    public DateTimeOffset SentAt { get; private set; }

    public DateTimeOffset? ReadAt { get; private set; }

    public static Message Send(Job job, Guid senderId, string body, string? photoKey, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(job);
        Guard.Against(senderId != job.DriverId && senderId != job.ShipperId, "Yalnızca işin tarafları mesajlaşabilir.");
        Guard.Against(job.Status == JobStatus.Cancelled, "İptal edilmiş iş için mesaj gönderilemez.");
        Guard.Against(IsReadOnly(job, now), "Bu iş tamamlanalı 30 günden fazla oldu; yazışma salt okunur.");
        return new Message(Guid.NewGuid(), job.Id, senderId, Guard.NotBlank(body, "Mesaj", MaxLength), photoKey, now);
    }

    /// <summary>UC-13 1a: iş tamamlandıktan 30 gün sonra yazışma salt okunur olur.</summary>
    public static bool IsReadOnly(Job job, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(job);
        return job.Status == JobStatus.Completed && now > job.StatusChangedAt + Deadlines.MessagingReadOnlyAfter;
    }

    public void MarkRead(DateTimeOffset now) => ReadAt ??= now;
}
