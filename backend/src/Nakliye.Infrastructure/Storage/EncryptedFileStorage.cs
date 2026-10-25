using System.Security.Cryptography;
using System.Text;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Storage;

/// <summary>
/// Dosyaları depoya yazmadan önce AES-256-GCM ile şifreler, okurken çözer (R4, KVKK).
/// Depo ele geçirilse bile anahtar olmadan belgeler okunamaz.
/// <para>
/// Biçim: [1 bayt sürüm][12 bayt nonce][16 bayt etiket][şifreli içerik]. Dosya anahtarı (key) ek veri olarak
/// imzaya katılır; şifreli bir dosya başka bir kaydın yerine konursa çözme başarısız olur.
/// </para>
/// </summary>
public sealed class EncryptedFileStorage(IFileStorage inner, byte[] key) : IFileStorage
{
    private const byte FormatVersion = 1;
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private const int HeaderSize = 1 + NonceSize + TagSize;

    public Task SaveAsync(string key, byte[] content, string contentType, CancellationToken cancellationToken) =>
        inner.SaveAsync(key, Encrypt(key, content), "application/octet-stream", cancellationToken);

    public async Task<byte[]> ReadAsync(string key, CancellationToken cancellationToken) =>
        Decrypt(key, await inner.ReadAsync(key, cancellationToken));

    public Task DeleteAsync(string key, CancellationToken cancellationToken) => inner.DeleteAsync(key, cancellationToken);

    internal byte[] Encrypt(string fileKey, byte[] plaintext)
    {
        ArgumentNullException.ThrowIfNull(plaintext);
        var output = new byte[HeaderSize + plaintext.Length];
        output[0] = FormatVersion;
        var nonce = output.AsSpan(1, NonceSize);
        RandomNumberGenerator.Fill(nonce);

        using var aes = new AesGcm(key, TagSize);
        aes.Encrypt(nonce, plaintext, output.AsSpan(HeaderSize), output.AsSpan(1 + NonceSize, TagSize), Encoding.UTF8.GetBytes(fileKey));
        return output;
    }

    internal byte[] Decrypt(string fileKey, byte[] stored)
    {
        ArgumentNullException.ThrowIfNull(stored);
        if (stored.Length < HeaderSize || stored[0] != FormatVersion)
        {
            throw new CryptographicException("Dosya beklenen şifreli biçimde değil.");
        }

        var plaintext = new byte[stored.Length - HeaderSize];
        using var aes = new AesGcm(key, TagSize);
        aes.Decrypt(
            stored.AsSpan(1, NonceSize),
            stored.AsSpan(HeaderSize),
            stored.AsSpan(1 + NonceSize, TagSize),
            plaintext,
            Encoding.UTF8.GetBytes(fileKey));
        return plaintext;
    }
}
