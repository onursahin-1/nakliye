using System.Text.Json;
using System.Text.RegularExpressions;

namespace Nakliye.IntegrationTests;

/// <summary>
/// NFR-03 (R4) denetimi: yanıtta telefon numarası var mı? JSON çözülüp bütün metin değerlerine bakılır.
/// Ham metinde "+90" aramak yetmez: System.Text.Json "+" karakterini varsayılan olarak "+" diye yazar,
/// bu yüzden ham metin araması numara sızsa bile hiçbir şey bulamaz.
/// </summary>
internal static partial class Phones
{
    public static bool Any(string json)
    {
        using var document = JsonDocument.Parse(json);
        return Walk(document.RootElement);
    }

    private static bool Walk(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.Object => element.EnumerateObject().Any(property => Walk(property.Value)),
        JsonValueKind.Array => element.EnumerateArray().Any(Walk),
        JsonValueKind.String => Phone().IsMatch(element.GetString()!),
        _ => false,
    };

    // +905XXXXXXXXX (kayıtlı biçim) ya da boşluklu yazımı.
    [GeneratedRegex(@"\+90\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}")]
    private static partial Regex Phone();
}
