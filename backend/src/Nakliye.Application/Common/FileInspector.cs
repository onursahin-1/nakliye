namespace Nakliye.Application.Common;

/// <summary>
/// Yüklenen dosyanın türünü ilk baytlarından ("magic number") anlar. Uzantıya ve istemcinin söylediği
/// türe güvenilmez (R8): adı .jpg olan bir program dosyası burada reddedilir.
/// </summary>
public static class FileInspector
{
    public const long MaxFileBytes = 10 * 1024 * 1024;

    public const string Jpeg = "image/jpeg";
    public const string Png = "image/png";
    public const string Pdf = "application/pdf";

    private static readonly (byte[] Signature, string ContentType)[] Signatures =
    [
        ([0xFF, 0xD8, 0xFF], Jpeg),
        ([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], Png),
        ([0x25, 0x50, 0x44, 0x46, 0x2D], Pdf), // "%PDF-"
    ];

    /// <summary>Desteklenen bir türse içerik türünü, değilse null döner.</summary>
    public static string? DetectContentType(ReadOnlySpan<byte> content)
    {
        foreach (var (signature, contentType) in Signatures)
        {
            if (content.StartsWith(signature))
            {
                return contentType;
            }
        }

        return null;
    }

    public static string ExtensionFor(string contentType) => contentType switch
    {
        Jpeg => ".jpg",
        Png => ".png",
        _ => ".pdf",
    };
}
