using System.Net;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;

namespace Nakliye.Infrastructure.Storage;

/// <summary>
/// S3 uyumlu depo (geliştirmede SeaweedFS, canlıda AWS S3 veya benzeri). Dosyalar herkese kapalı bir
/// kovada durur; dışarıya bağlantı verilmez, okuma yalnızca API üzerinden yapılır.
/// </summary>
public sealed partial class S3FileStorage : IFileStorage, IDisposable
{
    /// <summary>Depo yanıt vermezse istek askıda kalmasın; telefon da kendi zaman aşımına düşmeden anlamlı hata alsın.</summary>
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(10);

    private readonly AmazonS3Client _client;
    private readonly ILogger<S3FileStorage> _logger;
    private readonly string _bucket;
    private readonly bool _showErrorDetails;
    private readonly SemaphoreSlim _bucketLock = new(1, 1);
    private bool _bucketReady;

    public S3FileStorage(StorageOptions options, ILogger<S3FileStorage> logger)
    {
        ArgumentNullException.ThrowIfNull(options);
        _logger = logger;
        _bucket = options.Bucket;
        _showErrorDetails = options.ShowErrorDetails;
        _client = new AmazonS3Client(
            new BasicAWSCredentials(options.AccessKey, options.SecretKey),
            new AmazonS3Config
            {
                ServiceURL = options.ServiceUrl,
                AuthenticationRegion = options.Region,
                ForcePathStyle = true,
                Timeout = RequestTimeout,
                MaxErrorRetry = 1,

                // SeaweedFS gibi S3 uyumlu depolar yeni bütünlük başlıklarının hepsini desteklemiyor.
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
            });
    }

    public Task SaveAsync(string key, byte[] content, string contentType, CancellationToken cancellationToken) =>
        GuardAsync(key, async () =>
        {
            await EnsureBucketAsync(cancellationToken);
            using var stream = new MemoryStream(content, writable: false);
            await _client.PutObjectAsync(
                new PutObjectRequest { BucketName = _bucket, Key = key, InputStream = stream, ContentType = contentType },
                cancellationToken);
            return true;
        }, cancellationToken);

    public Task<byte[]> ReadAsync(string key, CancellationToken cancellationToken) =>
        GuardAsync(key, async () =>
        {
            try
            {
                using var response = await _client.GetObjectAsync(_bucket, key, cancellationToken);
                using var buffer = new MemoryStream();
                await response.ResponseStream.CopyToAsync(buffer, cancellationToken);
                return buffer.ToArray();
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                throw new FileNotFoundException("Dosya depoda bulunamadı.", key, ex);
            }
        }, cancellationToken);

    public Task DeleteAsync(string key, CancellationToken cancellationToken) =>
        GuardAsync(key, async () =>
        {
            await _client.DeleteObjectAsync(_bucket, key, cancellationToken);
            return true;
        }, cancellationToken);

    /// <summary>Sağlık kontrolü için: depoya ulaşılıyor mu?</summary>
    public async Task<bool> IsReachableAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _client.ListBucketsAsync(cancellationToken);
            return true;
        }
        catch (Exception ex) when (IsStorageFailure(ex, cancellationToken))
        {
            LogUnavailable(_logger, ex, "(sağlık kontrolü)");
            return false;
        }
    }

    public void Dispose()
    {
        _client.Dispose();
        _bucketLock.Dispose();
    }

    /// <summary>
    /// Depoya ulaşılamaması (kapalı, yanlış adres, kimlik hatası, zaman aşımı) kullanıcıya 503 ve anlaşılır mesaj
    /// olarak döner; asıl sebep log'a yazılır (`docker compose logs api`).
    /// </summary>
    private async Task<T> GuardAsync<T>(string key, Func<Task<T>> action, CancellationToken cancellationToken)
    {
        try
        {
            return await action();
        }
        catch (Exception ex) when (IsStorageFailure(ex, cancellationToken))
        {
            LogUnavailable(_logger, ex, key);
            throw new AppException(AppErrorCode.ServiceUnavailable, UnavailableMessage(ex), null, ex);
        }
    }

    /// <summary>Geliştirmede asıl sebep de mesaja eklenir; telefondaki ekran görüntüsü sorunu göstermeye yeter.</summary>
    private string UnavailableMessage(Exception ex)
    {
        const string message = "Dosya deposuna şu an ulaşılamıyor. Biraz sonra tekrar dene.";
        if (!_showErrorDetails)
        {
            return message;
        }

        var cause = ex is AmazonS3Exception s3 ? $"{(int)s3.StatusCode} {s3.ErrorCode}: {s3.Message}" : $"{ex.GetType().Name}: {ex.Message}";
        return $"{message} (geliştirme: {cause})";
    }

    private static bool IsStorageFailure(Exception ex, CancellationToken cancellationToken) =>
        ex is AmazonServiceException or AmazonClientException or HttpRequestException
        || (ex is OperationCanceledException && !cancellationToken.IsCancellationRequested);

    [LoggerMessage(Level = LogLevel.Error, Message = "Dosya deposuna ulaşılamadı: {Key}")]
    private static partial void LogUnavailable(ILogger logger, Exception exception, string key);

    /// <summary>Kova yoksa ilk yazmada oluşturulur; geliştirme ortamında elle kurulum gerekmez.</summary>
    private async Task EnsureBucketAsync(CancellationToken cancellationToken)
    {
        if (_bucketReady)
        {
            return;
        }

        await _bucketLock.WaitAsync(cancellationToken);
        try
        {
            if (!_bucketReady)
            {
                var buckets = await _client.ListBucketsAsync(cancellationToken);
                if (buckets.Buckets?.Exists(b => b.BucketName == _bucket) != true)
                {
                    await _client.PutBucketAsync(_bucket, cancellationToken);
                }

                _bucketReady = true;
            }
        }
        finally
        {
            _bucketLock.Release();
        }
    }
}
