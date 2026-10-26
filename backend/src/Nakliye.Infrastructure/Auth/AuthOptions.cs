namespace Nakliye.Infrastructure.Auth;

/// <summary>appsettings içindeki "Auth" bölümü. Anahtarlar kaynak koda değil ortam değişkenine yazılır.</summary>
public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    /// <summary>Kayıt bileti erişim token'ından farklı bir hedef kitleyle imzalanır; böylece API'ye giriş için kullanılamaz.</summary>
    public const string RegistrationAudienceSuffix = "-registration";

    public string Issuer { get; set; } = "nakliye-api";

    public string Audience { get; set; } = "nakliye-mobile";

    /// <summary>JWT imza anahtarı (HMAC-SHA256). En az 32 karakter.</summary>
    public string SigningKey { get; set; } = string.Empty;

    /// <summary>Kod ve yenileme token'ı özetleri için gizli anahtar (pepper). En az 32 karakter.</summary>
    public string HashKey { get; set; } = string.Empty;

    public int AccessTokenMinutes { get; set; } = 15;

    public int RegistrationTokenMinutes { get; set; } = 15;

    public int RefreshTokenDays { get; set; } = 30;

    /// <summary>Yönetici oturumunun toplam süresi (saat). Yenileme bu süreyi uzatmaz.</summary>
    public int AdminSessionHours { get; set; } = 12;

    public int ResendCooldownSeconds { get; set; } = 60;

    /// <summary>Doğrulama kodunu yanıtta da döndürür. Yalnızca Development ortamında dikkate alınır.</summary>
    public bool ExposeOtpInResponse { get; set; }

    /// <summary>
    /// Kod isteme ve doğrulama uç noktalarında IP başına dakikalık toplam istek sınırı (R7).
    /// Mobil operatörlerde birçok kullanıcı aynı IP'yi paylaşabildiği için çok düşük tutulmaz;
    /// asıl koruma numara başına bekleme süresi ve 3 hatada kilittir.
    /// </summary>
    public int OtpRequestsPerMinute { get; set; } = 10;

    public void Validate()
    {
        if (SigningKey.Length < 32 || HashKey.Length < 32)
        {
            throw new InvalidOperationException(
                "Auth:SigningKey ve Auth:HashKey en az 32 karakter olmalı. Geliştirme için appsettings.Development.json'a, sunucuda ortam değişkenine yazılır.");
        }
    }
}
