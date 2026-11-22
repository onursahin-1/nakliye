namespace Nakliye.Infrastructure.Routing;

/// <summary>"Routing" ayarları (FR-06, NFR-08).</summary>
public sealed class RoutingOptions
{
    public const string SectionName = "Routing";

    /// <summary>"StraightLine": kuş uçuşu × 1,25 (dış servis yok). "Osrm": OSRM ile karayolu mesafesi, hata olursa kuş uçuşu.</summary>
    public string Provider { get; set; } = "StraightLine";

    /// <summary>OSRM sunucusu. Varsayılan herkese açık tanıtım sunucusudur; canlıda ekip kendi sunucusunu kurmalıdır.</summary>
    public Uri OsrmBaseUrl { get; set; } = new("https://router.project-osrm.org");

    /// <summary>Bu sürede yanıt gelmezse kuş uçuşu tahmine dönülür; ilan formu beklemez.</summary>
    public int TimeoutSeconds { get; set; } = 3;

    public bool UsesOsrm => string.Equals(Provider, "Osrm", StringComparison.OrdinalIgnoreCase);
}
