using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Application.Notifications;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Delivery;

public sealed record DisputeInput(DisputeReason Reason, string Description);

/// <summary>UC-12 3a: tahmini varış (teslim noktasına) ve gecikme nedeni.</summary>
public sealed record DelayInput(DateTimeOffset EstimatedArrival, string Reason);

public sealed record JobPhoto(byte[] Content, string ContentType);

/// <summary>
/// UC-05 ve UC-12: şoför yüklemeyi, yola çıkışı ve teslimi işaretler (yükleme ve teslimde fotoğraf zorunlu, R9);
/// işveren teslimi onaylar ya da itiraz eder. Onayda emanetteki tutar şoföre aktarılır.
/// </summary>
public sealed class DeliveryService(
    IUserRepository users,
    ICompanyRepository companies,
    IVehicleRepository vehicles,
    IListingRepository listings,
    IJobRepository jobs,
    IPaymentService payments,
    IFileStorage storage,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    private JobViewFactory Views => new(users, companies, vehicles, listings, jobs);

    public const string ArrivedNote = "Şoför yükleme noktasına vardı.";

    private DeliverySettlement Settlement => new(jobs, payments, notifier, unitOfWork);

    /// <summary>UC-12 4a: çevrimdışı kuyruktan gelen adımın en fazla bu kadar eski olmasına izin verilir.</summary>
    public static readonly TimeSpan MaxOfflineAge = TimeSpan.FromHours(24);

    /// <summary>UC-12 4a: cihaz saati sunucudan biraz ileride olabilir; bu kadarı "şimdi" sayılır.</summary>
    public static readonly TimeSpan ClockSkew = TimeSpan.FromMinutes(5);

    /// <summary>Adım 1: yükleme tamamlandı, fotoğrafla.</summary>
    public Task<JobView> MarkLoadedAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        MarkLoadedAsync(driverId, jobId, photo, null, cancellationToken);

    /// <inheritdoc cref="MarkLoadedAsync(Guid, Guid, UploadedFile, CancellationToken)"/>
    /// <param name="occurredAt">UC-12 4a: çevrimdışı kaydedilen adımın cihazdaki zamanı.</param>
    public Task<JobView> MarkLoadedAsync(Guid driverId, Guid jobId, UploadedFile photo, DateTimeOffset? occurredAt, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, occurredAt, (job, now) => job.MarkLoaded(now), cancellationToken);

    /// <summary>UC-12: şoför yola çıktı.</summary>
    public Task<JobView> StartTransitAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken) =>
        StartTransitAsync(driverId, jobId, null, cancellationToken);

    /// <inheritdoc cref="StartTransitAsync(Guid, Guid, CancellationToken)"/>
    /// <param name="occurredAt">UC-12 4a: çevrimdışı kaydedilen adımın cihazdaki zamanı.</param>
    public Task<JobView> StartTransitAsync(Guid driverId, Guid jobId, DateTimeOffset? occurredAt, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, null, occurredAt, (job, now) => job.StartTransit(now), cancellationToken);

    /// <summary>Adım 2: teslim edildi, fotoğrafla. İşverenden onay beklenir (48 saat).</summary>
    public Task<JobView> MarkDeliveredAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        MarkDeliveredAsync(driverId, jobId, photo, null, cancellationToken);

    /// <inheritdoc cref="MarkDeliveredAsync(Guid, Guid, UploadedFile, CancellationToken)"/>
    /// <param name="occurredAt">UC-12 4a: çevrimdışı kaydedilen adımın cihazdaki zamanı; 48 saat yine sunucunun aldığı andan sayılır.</param>
    public Task<JobView> MarkDeliveredAsync(Guid driverId, Guid jobId, UploadedFile photo, DateTimeOffset? occurredAt, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, occurredAt, (job, now) => job.MarkDelivered(now), cancellationToken);

    /// <summary>UC-12 adım 1: "Yükleme noktasındayım"; işverene bildirilir ve durum geçmişine yazılır.</summary>
    public Task<JobView> ArriveAtPickupAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken) =>
        ArriveAtPickupAsync(driverId, jobId, null, cancellationToken);

    /// <inheritdoc cref="ArriveAtPickupAsync(Guid, Guid, CancellationToken)"/>
    /// <param name="occurredAt">UC-12 4a: çevrimdışı kaydedilen varışın cihazdaki zamanı.</param>
    public async Task<JobView> ArriveAtPickupAsync(Guid driverId, Guid jobId, DateTimeOffset? occurredAt, CancellationToken cancellationToken)
    {
        var job = await DriverJobAsync(driverId, jobId, cancellationToken);
        var now = clock.UtcNow;
        var at = await OccurredAtAsync(job, occurredAt, now, cancellationToken) ?? now;
        try
        {
            job.ArriveAtPickup(at);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Conflict, error.Message, innerException: error);
        }

        jobs.AddEvent(JobStatusEvent.Remark(job, driverId, at, ArrivedNote));
        notifier.ArrivedAtPickup(job);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>UC-12 3a: şoför tahmini varışı ve nedeni girer; işverene bildirilir, durum geçmişine yazılır.</summary>
    public async Task<JobView> ReportDelayAsync(Guid driverId, Guid jobId, DelayInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var job = await DriverJobAsync(driverId, jobId, cancellationToken);
        if (!job.IsBeforeDelivery)
        {
            throw new AppException(AppErrorCode.Conflict, "Gecikme yalnızca teslimden önce bildirilir.");
        }

        var now = clock.UtcNow;
        try
        {
            job.ReportDelay(input.EstimatedArrival, input.Reason, now);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Validation, error.Message, innerException: error);
        }

        jobs.AddEvent(JobStatusEvent.Remark(job, driverId, now, $"Gecikme bildirildi. Tahmini varış: {TurkeyTime.Format(input.EstimatedArrival)}. Neden: {job.DelayReason}"));
        notifier.DelayReported(job);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>Adım 4–6: işveren teslimi onaylar; ödeme şoföre geçer, iş tamamlanır.</summary>
    public async Task<JobView> ConfirmAsync(Guid shipperId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await ShipperJobAsync(shipperId, jobId, cancellationToken);
        EnsureDelivered(job);
        try
        {
            await Settlement.ConfirmAsync(job, shipperId, null, clock.UtcNow, cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            // NFR-04: aynı anda gelen ikinci onay (çift dokunma ya da 48 saat otomatik onayı) veya itiraz iş satırında
            // çakışır; bu istek para hareket ettirmeden düşer.
            throw new AppException(AppErrorCode.Conflict, "Bu teslim az önce onaylandı ya da itiraza düştü; ödeme bu istekle aktarılmadı.", innerException: error);
        }

        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>
    /// UC-05 4a ve UC-14 adım 1–3: teslim edilmiş işte taraflardan biri itiraz eder (işveren: eksik/hasarlı teslim;
    /// şoför: ör. ödeme anlaşmazlığı). Ödeme yönetici kararına kadar emanette bekler; karşı taraf yanıt verir.
    /// </summary>
    public async Task<JobView> DisputeAsync(Guid userId, Guid jobId, DisputeInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        EnsureDelivered(job);
        var now = clock.UtcNow;
        // Dispute.Open işi de "itirazda" durumuna geçirir.
        var dispute = Dispute.Open(job, userId, input.Reason, input.Description, now);
        jobs.AddDispute(dispute);
        var side = userId == job.DriverId ? "Şoför" : "İşveren";
        jobs.AddEvent(JobStatusEvent.Record(job, userId, note: $"{side} itiraz açtı; ödeme yönetici kararına kadar emanette."));
        notifier.DisputeOpened(job, userId);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>Durum geçmişindeki fotoğraf; yalnızca işin şoförü ve işvereni görür (R2, R4).</summary>
    public async Task<JobPhoto> ReadPhotoAsync(Guid userId, Guid jobId, Guid eventId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        var item = (await jobs.ListEventsAsync(job.Id, cancellationToken)).FirstOrDefault(e => e.Id == eventId);
        if (item?.PhotoKey is not { } key)
        {
            throw new AppException(AppErrorCode.NotFound, "Fotoğraf bulunamadı.");
        }

        return await JobPhotos.ReadStoredAsync(storage, key, cancellationToken);
    }

    /// <summary>
    /// UC-12 4a: çevrimdışı kaydedilen adımın zamanını doğrular. Cihaz saati biraz ileride ise "şimdi" sayılır;
    /// 24 saatten eski ya da işin son kaydından önceki zaman kabul edilmez (R9: geçmiş geriye doğru yazılamaz).
    /// </summary>
    private async Task<DateTimeOffset?> OccurredAtAsync(Job job, DateTimeOffset? reported, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (reported is not { } value)
        {
            return null;
        }

        // Npgsql timestamptz'ye yalnızca UTC yazar; cihaz +03:00 gönderebilir.
        var at = value.ToUniversalTime();

        if (at > now + ClockSkew)
        {
            throw new AppException(AppErrorCode.Validation, "Adımın zamanı ileri bir saat olamaz; cihazın saatini kontrol et.");
        }

        if (at >= now)
        {
            return now;
        }

        if (at < now - MaxOfflineAge)
        {
            throw new AppException(AppErrorCode.Validation, "Çevrimdışı kaydedilen adım 24 saatten eski; adımı yeniden işaretle.");
        }

        var last = (await jobs.ListEventsAsync(job.Id, cancellationToken)).Select(e => e.OccurredAt).DefaultIfEmpty(DateTimeOffset.MinValue).Max();
        return at < last
            ? throw new AppException(AppErrorCode.Validation, "Adımın zamanı işin son kaydından önce olamaz.")
            : at;
    }

    private async Task<JobView> DriverStepAsync(
        Guid driverId,
        Guid jobId,
        UploadedFile? photo,
        DateTimeOffset? occurredAt,
        Action<Job, DateTimeOffset> step,
        CancellationToken cancellationToken)
    {
        var job = await DriverJobAsync(driverId, jobId, cancellationToken);
        var now = clock.UtcNow;
        var at = await OccurredAtAsync(job, occurredAt, now, cancellationToken);
        var bytes = photo is null ? null : await JobPhotos.ReadAsync(photo, cancellationToken);
        try
        {
            step(job, now);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Conflict, "İş bu adıma hazır değil; sayfayı yenile.", innerException: error);
        }

        var key = bytes is null ? null : await JobPhotos.StoreAsync(storage, job.Id, bytes, cancellationToken);
        var note = at is { } offline && offline < now ? $"Çevrimdışı kaydedildi; sunucuya {TurkeyTime.Format(now)} ulaştı." : null;
        jobs.AddEvent(JobStatusEvent.Record(job, driverId, key, note, at));
        notifier.JobProgress(job);
        await JobPhotos.SaveOrForgetAsync(unitOfWork, storage, key, cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    private async Task<Job> PartyJobAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        return job is not null && (job.DriverId == userId || job.ShipperId == userId)
            ? job
            : throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
    }

    private async Task<Job> DriverJobAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(driverId, jobId, cancellationToken);
        return job.DriverId == driverId
            ? job
            : throw new AppException(AppErrorCode.Forbidden, "Bu adımı yalnızca işin şoförü işaretler.");
    }

    private async Task<Job> ShipperJobAsync(Guid shipperId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(shipperId, jobId, cancellationToken);
        return job.ShipperId == shipperId
            ? job
            : throw new AppException(AppErrorCode.Forbidden, "Teslimi yalnızca işin işvereni onaylar.");
    }

    private static void EnsureDelivered(Job job)
    {
        if (job.Status != JobStatus.Delivered)
        {
            throw new AppException(AppErrorCode.Conflict, "Teslim henüz işaretlenmedi ya da zaten sonuçlandı.");
        }
    }
}
