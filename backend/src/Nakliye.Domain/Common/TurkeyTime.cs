using System.Globalization;

namespace Nakliye.Domain.Common;

/// <summary>Kullanıcıya gösterilen saatler Türkiye saatiyle (UTC+3, yaz saati uygulaması yok).</summary>
public static class TurkeyTime
{
    public static readonly TimeSpan Offset = TimeSpan.FromHours(3);

    // Ay adları elle yazılır: sunucu imajında kültür verisi olmasa da aynı çıktı alınır.
    private static readonly string[] Months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

    /// <summary>"29 Eki 14:00" biçimi.</summary>
    public static string Format(DateTimeOffset value)
    {
        var local = value.ToOffset(Offset);
        return string.Create(CultureInfo.InvariantCulture, $"{local.Day} {Months[local.Month - 1]} {local:HH:mm}");
    }
}
