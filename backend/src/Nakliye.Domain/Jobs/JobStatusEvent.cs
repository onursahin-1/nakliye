using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

/// <summary>İşin durum geçmişindeki tek bir adım (UC-12). Kim, ne zaman, hangi duruma getirdi (R9: inkâr edilemezlik).</summary>
public sealed class JobStatusEvent : Entity
{
    private JobStatusEvent(Guid id, Guid jobId, JobStatus status, Guid actorId, DateTimeOffset occurredAt, string? photoKey, string? note)
        : base(id)
    {
        JobId = jobId;
        Status = status;
        ActorId = actorId;
        OccurredAt = occurredAt;
        PhotoKey = photoKey;
        Note = note;
    }

    private JobStatusEvent()
    {
    }

    public Guid JobId { get; private set; }

    public JobStatus Status { get; private set; }

    public Guid ActorId { get; private set; }

    public DateTimeOffset OccurredAt { get; private set; }

    public string? PhotoKey { get; private set; }

    public string? Note { get; private set; }

    public static JobStatusEvent Record(Job job, Guid actorId, string? photoKey = null, string? note = null)
    {
        ArgumentNullException.ThrowIfNull(job);
        Guard.Against(note is { Length: > 500 }, "Not en fazla 500 karakter olabilir.");
        return new JobStatusEvent(Guid.NewGuid(), job.Id, job.Status, Guard.NotEmpty(actorId, "İşlemi yapan"), job.StatusChangedAt, photoKey, note);
    }
}
