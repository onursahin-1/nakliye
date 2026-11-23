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

    /// <param name="occurredAt">
    /// UC-12 4a: çevrimdışı kuyruğa alınıp sonradan gönderilen adımın cihazdaki zamanı. Verilmezse durumun değiştiği
    /// (sunucu) an yazılır. Süreler (ör. 48 saatlik onay) her zaman sunucunun aldığı andan sayılır.
    /// </param>
    public static JobStatusEvent Record(Job job, Guid actorId, string? photoKey = null, string? note = null, DateTimeOffset? occurredAt = null)
    {
        occurredAt = occurredAt?.ToUniversalTime();
        ArgumentNullException.ThrowIfNull(job);
        Guard.Against(note is { Length: > 500 }, "Not en fazla 500 karakter olabilir.");
        Guard.Against(occurredAt > job.StatusChangedAt, "Adımın zamanı sunucunun aldığı andan sonra olamaz.");
        return new JobStatusEvent(Guid.NewGuid(), job.Id, job.Status, Guard.NotEmpty(actorId, "İşlemi yapan"), occurredAt ?? job.StatusChangedAt, photoKey, note);
    }

    /// <summary>
    /// Durum değiştirmeyen bir kayıt; ör. UC-14 adım 4'te karşı tarafın itiraza yanıtı.
    /// İşin o anki durumuyla ve verilen anla yazılır.
    /// </summary>
    public static JobStatusEvent Remark(Job job, Guid actorId, DateTimeOffset at, string note, string? photoKey = null)
    {
        ArgumentNullException.ThrowIfNull(job);
        var text = Guard.NotBlank(note, "Not", 500);
        return new JobStatusEvent(Guid.NewGuid(), job.Id, job.Status, Guard.NotEmpty(actorId, "İşlemi yapan"), at.ToUniversalTime(), photoKey, text);
    }
}
