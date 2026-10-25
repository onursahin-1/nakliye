namespace Nakliye.Application.Abstractions;

/// <summary>
/// Belge ve fotoğraf deposu (S3 uyumlu). Altyapı katmanı dosyayı yazmadan önce şifreler, okurken çözer;
/// bu katman dosyayı açık hâliyle görür.
/// </summary>
public interface IFileStorage
{
    Task SaveAsync(string key, byte[] content, string contentType, CancellationToken cancellationToken);

    /// <summary>Dosya yoksa <see cref="FileNotFoundException"/> fırlatır.</summary>
    Task<byte[]> ReadAsync(string key, CancellationToken cancellationToken);

    /// <summary>Dosya yoksa sessizce geçer.</summary>
    Task DeleteAsync(string key, CancellationToken cancellationToken);
}
