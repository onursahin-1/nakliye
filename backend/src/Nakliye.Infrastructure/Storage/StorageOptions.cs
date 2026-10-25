namespace Nakliye.Infrastructure.Storage;

/// <summary>appsettings içindeki "Storage" bölümü: S3 uyumlu dosya deposu ve şifreleme anahtarı.</summary>
public sealed class StorageOptions
{
    public const string SectionName = "Storage";

    /// <summary>Geliştirmede docker-compose'daki SeaweedFS (http://localhost:8333); canlıda S3 adresi.</summary>
    public string ServiceUrl { get; set; } = "http://localhost:8333";

    public string Region { get; set; } = "us-east-1";

    public string AccessKey { get; set; } = "nakliye";

    public string SecretKey { get; set; } = "nakliye-dev-secret";

    public string Bucket { get; set; } = "nakliye";

    /// <summary>
    /// Dosyaları şifrelemek için 32 baytlık AES-256 anahtarı, base64 olarak.
    /// Kaybedilirse depodaki dosyalar okunamaz; canlıda ortam değişkeninde (Storage__EncryptionKey) tutulur.
    /// </summary>
    public string EncryptionKey { get; set; } = string.Empty;

    /// <summary>Depo hatasının asıl sebebi kullanıcıya dönen mesaja eklensin mi? Yalnızca geliştirmede açılır.</summary>
    public bool ShowErrorDetails { get; set; }

    public byte[] ReadEncryptionKey()
    {
        try
        {
            var key = Convert.FromBase64String(EncryptionKey);
            if (key.Length == 32)
            {
                return key;
            }
        }
        catch (FormatException)
        {
            // Aşağıdaki açıklayıcı hata fırlatılır.
        }

        throw new InvalidOperationException(
            "Storage:EncryptionKey 32 baytlık base64 anahtar olmalı. Üretmek için: [Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }) -as [byte[]])");
    }
}
