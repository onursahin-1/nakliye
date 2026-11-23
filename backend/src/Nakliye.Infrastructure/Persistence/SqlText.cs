namespace Nakliye.Infrastructure.Persistence;

/// <summary>
/// H19: Türkçe harf duyarsız arama. PostgreSQL ILIKE büyük "I"yı "i"ye çevirir, "ı"ya değil; "ışık" ile "Işık"
/// eşleşmez. Arama yapılan sütun ve aranan metin aynı tabloyla katlanır, sonra ILIKE büyük/küçük farkını kaldırır.
/// </summary>
public static class SqlText
{
    /// <summary>Katlanan harfler; <see cref="AsciiLetters"/> ile aynı sırada.</summary>
    public const string TurkishLetters = "İIıŞşĞğÜüÖöÇç";

    public const string AsciiLetters = "iiissgguuoocc";

    /// <summary>PostgreSQL translate(); yalnızca sorgu içinde kullanılır (AppDbContext'te eşlenir).</summary>
    public static string Translate(string input, string from, string to) =>
        throw new NotSupportedException($"translate({input}, {from}, {to}) yalnızca veritabanı sorgusunda kullanılır.");

    /// <summary>Aranan metni sütunla aynı biçimde katlar ve küçük harfe çevirir.</summary>
    public static string FoldTurkish(string text)
    {
        ArgumentNullException.ThrowIfNull(text);
        var letters = text.ToCharArray();
        for (var i = 0; i < letters.Length; i++)
        {
            var index = TurkishLetters.IndexOf(letters[i], StringComparison.Ordinal);
            if (index >= 0)
            {
                letters[i] = AsciiLetters[index];
            }
        }

        return new string(letters).ToLowerInvariant();
    }
}
