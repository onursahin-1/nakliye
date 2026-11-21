using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Notifications;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Messaging;

/// <summary>
/// UC-13: eşleşen taraflar iş üzerinden yazışır (FR-19). Yazışma işe bağlı saklanır ve itirazda yöneticiye kanıt olarak
/// açılır (UC-14 adım 5). Karşı taraf açınca mesajlar okundu işaretlenir (adım 5). Telefonu olmayan taraf bile
/// platform içinde haberleşebilir; IBAN gibi ödeme bilgisi yazılırsa gönderen uyarılır (3a).
/// </summary>
public sealed class MessageService(
    IJobRepository jobs,
    IMessageRepository messages,
    IFileStorage storage,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Adım 2 ve 5: yazışmayı açar; karşı tarafın okunmamış mesajları okundu olur.</summary>
    public async Task<ConversationView> GetAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        var list = await messages.ListForJobAsync(job.Id, cancellationToken);
        var now = clock.UtcNow;
        var unread = list.Where(message => message.SenderId != userId && message.ReadAt is null).ToList();
        foreach (var message in unread)
        {
            message.MarkRead(now);
        }

        var cleared = await notifier.ClearMessageAlertsAsync(userId, job.Id, cancellationToken);
        if (unread.Count > 0 || cleared)
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        return new ConversationView(job.Id, IsClosed(job, now), list.Select(message => ViewOf(job, message, userId)).ToList());
    }

    /// <summary>Adım 3–4: mesaj (ve isteğe bağlı fotoğraf) kaydedilir.</summary>
    public async Task<SentMessageView> SendAsync(Guid userId, Guid jobId, string text, UploadedFile? photo, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        var now = clock.UtcNow;
        if (IsClosed(job, now))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu iş için yazışma kapandı; mesajlar salt okunur.");
        }

        var body = (text ?? string.Empty).Trim();
        if (body.Length is 0 or > Message.MaxLength)
        {
            throw new AppException(AppErrorCode.Validation, $"Mesaj boş olamaz ve en fazla {Message.MaxLength} karakter olabilir.");
        }

        var bytes = photo is null ? null : await JobPhotos.ReadAsync(photo, cancellationToken);
        var key = bytes is null ? null : await JobPhotos.StoreAsync(storage, job.Id, bytes, cancellationToken);
        var message = Message.Send(job, userId, body, key, now);
        messages.Add(message);
        await notifier.MessageReceivedAsync(job, userId, cancellationToken);
        await JobPhotos.SaveOrForgetAsync(unitOfWork, storage, key, cancellationToken);
        return new SentMessageView(ViewOf(job, message, userId), PaymentHint.Mentions(body));
    }

    /// <summary>Mesaj fotoğrafını yalnızca işin tarafları görür (R2, R4).</summary>
    public async Task<JobPhoto> ReadPhotoAsync(Guid userId, Guid jobId, Guid messageId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        return await PhotoOfAsync(job.Id, messageId, cancellationToken);
    }

    /// <summary>UC-14 adım 5: itiraz incelemesinde yönetici yazışmayı görür; okundu bilgisi değişmez.</summary>
    public async Task<ConversationView> GetForDisputeAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await DisputedJobAsync(jobId, cancellationToken);
        var list = await messages.ListForJobAsync(job.Id, cancellationToken);
        return new ConversationView(job.Id, true, list.Select(message => ViewOf(job, message, Guid.Empty)).ToList());
    }

    /// <summary>Yönetici, itirazdaki işin mesaj fotoğrafını görür.</summary>
    public async Task<JobPhoto> ReadPhotoForDisputeAsync(Guid jobId, Guid messageId, CancellationToken cancellationToken)
    {
        var job = await DisputedJobAsync(jobId, cancellationToken);
        return await PhotoOfAsync(job.Id, messageId, cancellationToken);
    }

    /// <summary>1a: iptal edilmiş iş ya da tamamlanalı 30 gün geçmiş iş.</summary>
    public static bool IsClosed(Job job, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(job);
        return job.Status == JobStatus.Cancelled || Message.IsReadOnly(job, now);
    }

    private async Task<JobPhoto> PhotoOfAsync(Guid jobId, Guid messageId, CancellationToken cancellationToken)
    {
        var message = (await messages.ListForJobAsync(jobId, cancellationToken)).FirstOrDefault(item => item.Id == messageId);
        if (message?.PhotoKey is not { } key)
        {
            throw new AppException(AppErrorCode.NotFound, "Fotoğraf bulunamadı.");
        }

        return await JobPhotos.ReadStoredAsync(storage, key, cancellationToken);
    }

    private async Task<Job> PartyJobAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        return job is not null && (job.DriverId == userId || job.ShipperId == userId)
            ? job
            : throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
    }

    private async Task<Job> DisputedJobAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        var dispute = job is null ? null : await jobs.FindDisputeAsync(job.Id, cancellationToken);
        return job is not null && dispute is not null
            ? job
            : throw new AppException(AppErrorCode.NotFound, "Bu işte itiraz yok.");
    }

    private static MessageView ViewOf(Job job, Message message, Guid viewerId) =>
        new(
            message.Id,
            message.SenderId == viewerId,
            message.SenderId == job.DriverId ? "driver" : "shipper",
            message.Body,
            message.PhotoKey is not null,
            message.SentAt,
            message.ReadAt);
}
