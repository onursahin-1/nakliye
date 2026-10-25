namespace Nakliye.Application.Common;

/// <summary>Uygulama katmanının ürettiği hata türleri. API katmanı bunları HTTP durum kodlarına çevirir.</summary>
public enum AppErrorCode
{
    /// <summary>400: girdi veya kod geçersiz.</summary>
    Validation = 0,

    /// <summary>401: oturum yok, token geçersiz veya süresi dolmuş.</summary>
    Unauthorized = 1,

    /// <summary>404</summary>
    NotFound = 2,

    /// <summary>409: kayıt zaten var.</summary>
    Conflict = 3,

    /// <summary>429: çok sık istek; <see cref="AppException.RetryAt"/> dolu gelir.</summary>
    TooManyRequests = 4,

    /// <summary>423: numara geçici olarak kilitli (UC-07 3a); <see cref="AppException.RetryAt"/> dolu gelir.</summary>
    Locked = 5,

    /// <summary>403: işlem bu hesap için yasak (ör. askıya alınmış hesap).</summary>
    Forbidden = 6,

    /// <summary>503: bağımlı bir servis (ör. dosya deposu) şu an yanıt vermiyor.</summary>
    ServiceUnavailable = 7,
}

public sealed class AppException : Exception
{
    public AppException(AppErrorCode code, string message, DateTimeOffset? retryAt = null, Exception? innerException = null)
        : base(message, innerException)
    {
        Code = code;
        RetryAt = retryAt;
    }

    public AppException()
    {
    }

    public AppException(string message)
        : base(message)
    {
    }

    public AppException(string message, Exception innerException)
        : base(message, innerException)
    {
    }

    public AppErrorCode Code { get; }

    /// <summary>Kilit veya bekleme süresinin bittiği an.</summary>
    public DateTimeOffset? RetryAt { get; }
}
