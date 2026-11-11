using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Delivery;

public sealed record DisputeInput(DisputeReason Reason, string Description);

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
    IUnitOfWork unitOfWork,
    IClock clock)
{
    private JobViewFactory Views => new(users, companies, vehicles, listings, jobs);

    private DeliverySettlement Settlement => new(jobs, payments);

    /// <summary>Adım 1: yükleme tamamlandı, fotoğrafla.</summary>
    public Task<JobView> MarkLoadedAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, (job, now) => job.MarkLoaded(now), cancellationToken);

    /// <summary>UC-12: şoför yola çıktı.</summary>
    public Task<JobView> StartTransitAsync(Guid driverId, Guid jobId, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, null, (job, now) => job.StartTransit(now), cancellationToken);

    /// <summary>Adım 2: teslim edildi, fotoğrafla. İşverenden onay beklenir (48 saat).</summary>
    public Task<JobView> MarkDeliveredAsync(Guid driverId, Guid jobId, UploadedFile photo, CancellationToken cancellationToken) =>
        DriverStepAsync(driverId, jobId, photo, (job, now) => job.MarkDelivered(now), cancellationToken);

    /// <summary>Adım 4–6: işveren teslimi onaylar; ödeme şoföre geçer, iş tamamlanır.</summary>
    public async Task<JobView> ConfirmAsync(Guid shipperId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await ShipperJobAsync(shipperId, jobId, cancellationToken);
        EnsureDelivered(job);
        await Settlement.ConfirmAsync(job, shipperId, null, clock.UtcNow, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>4a: işveren itiraz eder; ödeme yönetici karar verene kadar emanette bekler (UC-14).</summary>
    public async Task<JobView> DisputeAsync(Guid shipperId, Guid jobId, DisputeInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var job = await ShipperJobAsync(shipperId, jobId, cancellationToken);
        EnsureDelivered(job);
        var now = clock.UtcNow;
        // Dispute.Open işi de "itirazda" durumuna geçirir.
        var dispute = Dispute.Open(job, shipperId, input.Reason, input.Description, now);
        jobs.AddDispute(dispute);
        jobs.AddEvent(JobStatusEvent.Record(job, shipperId, note: "İtiraz açıldı; ödeme yönetici kararına kadar emanette."));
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

        var content = await storage.ReadAsync(key, cancellationToken);
        return new JobPhoto(content, FileInspector.DetectContentType(content) ?? FileInspector.Jpeg);
    }

    private async Task<JobView> DriverStepAsync(
        Guid driverId,
        Guid jobId,
        UploadedFile? photo,
        Action<Job, DateTimeOffset> step,
        CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(driverId, jobId, cancellationToken);
        if (job.DriverId != driverId)
        {
            throw new AppException(AppErrorCode.Forbidden, "Bu adımı yalnızca işin şoförü işaretler.");
        }

        var bytes = photo is null ? null : await ReadUploadAsync(photo, cancellationToken);
        try
        {
            step(job, clock.UtcNow);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Conflict, "İş bu adıma hazır değil; sayfayı yenile.", innerException: error);
        }

        var key = bytes is null ? null : await StorePhotoAsync(job.Id, bytes, cancellationToken);
        jobs.AddEvent(JobStatusEvent.Record(job, driverId, key));
        await SaveOrForgetPhotoAsync(key, cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    private async Task<Job> PartyJobAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        return job is not null && (job.DriverId == userId || job.ShipperId == userId)
            ? job
            : throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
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

    /// <summary>R8: yalnızca JPEG veya PNG, en fazla 10 MB.</summary>
    private static async Task<byte[]> ReadUploadAsync(UploadedFile photo, CancellationToken cancellationToken)
    {
        if (photo.Length <= 0 || photo.Length > FileInspector.MaxFileBytes)
        {
            throw new AppException(AppErrorCode.Validation, "Fotoğraf boş olamaz ve en fazla 10 MB olabilir.");
        }

        using var buffer = new MemoryStream((int)photo.Length);
        await photo.Content.CopyToAsync(buffer, cancellationToken);
        var bytes = buffer.ToArray();
        return FileInspector.DetectContentType(bytes) is FileInspector.Jpeg or FileInspector.Png
            ? bytes
            : throw new AppException(AppErrorCode.Validation, "Yalnızca JPEG veya PNG fotoğraf yüklenebilir.");
    }

    private async Task<string> StorePhotoAsync(Guid jobId, byte[] bytes, CancellationToken cancellationToken)
    {
        var contentType = FileInspector.DetectContentType(bytes)!;
        var key = $"jobs/{jobId:N}/{Guid.NewGuid():N}{FileInspector.ExtensionFor(contentType)}";
        await storage.SaveAsync(key, bytes, contentType, cancellationToken);
        return key;
    }

    /// <summary>Kayıt başarısız olursa depoya yazılmış fotoğraf silinir; yetim dosya kalmaz.</summary>
    private async Task SaveOrForgetPhotoAsync(string? key, CancellationToken cancellationToken)
    {
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException) when (key is not null)
        {
            await storage.DeleteAsync(key, CancellationToken.None);
            throw;
        }
    }
}
