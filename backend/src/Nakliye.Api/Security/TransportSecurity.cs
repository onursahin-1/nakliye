using Microsoft.AspNetCore.HttpOverrides;

namespace Nakliye.Api.Security;

/// <param name="RequireHttps">HTTP → HTTPS yönlendirme ve HSTS. Varsayılan: geliştirme dışındaki her ortamda açık.</param>
/// <param name="TrustForwardedHeaders">
/// TLS'i bir ters vekil (reverse proxy) sonlandırıyorsa vekilin X-Forwarded-* başlıklarına güvenilir. Yalnızca ayarla açılır:
/// vekil yokken bu başlıklara güvenmek, istemcinin IP'sini taklit edip kod isteme sınırını (R7) aşmasına izin verir.
/// </param>
internal sealed record TransportSettings(bool RequireHttps, bool TrustForwardedHeaders);

/// <summary>NFR-02: tüm trafik TLS ile; her yanıtta güvenlik başlıkları.</summary>
internal static class TransportSecurity
{
    public static TransportSettings AddTransportSecurity(this WebApplicationBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        var settings = new TransportSettings(
            builder.Configuration.GetValue("Security:RequireHttps", !builder.Environment.IsDevelopment()),
            builder.Configuration.GetValue("Security:TrustForwardedHeaders", false));

        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.KnownIPNetworks.Clear();
            options.KnownProxies.Clear();
        });
        builder.Services.AddHsts(options =>
        {
            options.MaxAge = TimeSpan.FromDays(365);
            options.IncludeSubDomains = true;
        });
        return settings;
    }

    /// <summary>Hata işleyicisinden önce çağrılır; hata yanıtları da başlıkları taşır.</summary>
    public static void UseTransportSecurity(this WebApplication app, TransportSettings settings)
    {
        ArgumentNullException.ThrowIfNull(app);
        ArgumentNullException.ThrowIfNull(settings);
        if (settings.TrustForwardedHeaders)
        {
            app.UseForwardedHeaders();
        }

        app.UseMiddleware<SecurityHeadersMiddleware>();
        if (settings.RequireHttps)
        {
            app.UseHsts();
            app.UseHttpsRedirection();
        }
    }
}
