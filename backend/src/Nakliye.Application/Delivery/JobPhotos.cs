using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Onboarding;

namespace Nakliye.Application.Delivery;

/// <summary>
/// İş fotoğrafları: yükleme, teslim (UC-05, R9) ve itiraz kanıtı (UC-14). Yalnızca JPEG veya PNG, en fazla 10 MB (R8).
/// </summary>
internal static class JobPhotos
{
    public static async Task<byte[]> ReadAsync(UploadedFile photo, CancellationToken cancellationToken)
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

    public static async Task<string> StoreAsync(IFileStorage storage, Guid jobId, byte[] bytes, CancellationToken cancellationToken)
    {
        var contentType = FileInspector.DetectContentType(bytes)!;
        var key = $"jobs/{jobId:N}/{Guid.NewGuid():N}{FileInspector.ExtensionFor(contentType)}";
        await storage.SaveAsync(key, bytes, contentType, cancellationToken);
        return key;
    }

    /// <summary>Kayıt başarısız olursa depoya yazılmış fotoğraf silinir; yetim dosya kalmaz.</summary>
    public static async Task SaveOrForgetAsync(IUnitOfWork unitOfWork, IFileStorage storage, string? key, CancellationToken cancellationToken)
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

    public static async Task<JobPhoto> ReadStoredAsync(IFileStorage storage, string key, CancellationToken cancellationToken)
    {
        var content = await storage.ReadAsync(key, cancellationToken);
        return new JobPhoto(content, FileInspector.DetectContentType(content) ?? FileInspector.Jpeg);
    }
}
