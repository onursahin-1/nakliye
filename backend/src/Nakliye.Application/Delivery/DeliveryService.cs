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

    private DeliverySettlement Settlement => new(jobs, payments, notifier);

    /// <summary>Adım 1: yükleme tamamlandı, fotoğrafla.</summary>
    public Task<JobView> MarkLoadedAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, (job, now) => job.MarkLoaded(now), cancellationToken);

    /// <summary>UC-12: şoför yola çıktı.</summary>
    public Task<JobView> StartTransitAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, null, (job, now) => job.StartTransit(now), cancellationToken);

    /// <summary>Adım 2: teslim edildi, fotoğrafla. İşverenden onay beklenir (48 saat).</summary>
    public Task<JobView> MarkDeliveredAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, (job, now) => job.MarkDelivered(now), cancellationToken);

    /// <summary>UC-12 adım 1: "Yükleme noktasındayım"; işverene bildirilir ve durum geçmişine yazılır.</summary>
    public async Task<JobView> ArriveAtPickupAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await DriverJobAsync(driverId, jobId, cancellationToken);
        var now = clock.UtcNow;
        try
        {
            job.ArriveAtPickup(now);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Conflict, error.Message, innerException: error);
        }

        jobs.AddEvent(JobStatusEvent.Remark(job, driverId, now, ArrivedNote));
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
        await Settlement.ConfirmAsync(job, shipperId, null, clock.UtcNow, cancellationToken);
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            // NFR-04: aynı anda gelen ikinci onay (çift dokunma ya da 48 saat otomatik onayı) ikinci ödemeyi yazamaz.
            throw new AppException(AppErrorCode.Conflict, "Bu teslim az önce onaylandı; ödeme bir kez aktarıldı.", innerException: error);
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

    private async Task<JobView> DriverStepAsync(
        Guid driverId,
        Guid jobId,
        UploadedFile? photo,
        Action<Job, DateTimeOffset> step,
        CancellationToken cancellationToken)
    {
        var job = await DriverJobAsync(driverId, jobId, cancellationToken);
        var bytes = photo is null ? null : await JobPhotos.ReadAsync(photo, cancellationToken);
        try
        {
            step(job, clock.UtcNow);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Conflict, "İş bu adıma hazır değil; sayfayı yenile.", innerException: error);
        }

        var key = bytes is null ? null : await JobPhotos.StoreAsync(storage, job.Id, bytes, cancellationToken);
        jobs.AddEvent(JobStatusEvent.Record(job, driverId, key));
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
