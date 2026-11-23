namespace Nakliye.Api.Security;

/// <summary>
/// NFR-02: her yanıta temel güvenlik başlıkları eklenir. API yalnızca JSON ve dosya döndüğü için tarayıcıda çerçeve
/// içinde açılması, içerik türünün tahmin edilmesi ve adresin başka sitelere sızması engellenir. Kişisel veri içeren
/// yanıtlar ara belleklerde (proxy, tarayıcı) saklanmaz.
/// </summary>
internal sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers.XContentTypeOptions = "nosniff";
            headers.XFrameOptions = "DENY";
            headers["Referrer-Policy"] = "no-referrer";
            headers["Cross-Origin-Resource-Policy"] = "same-origin";
            if (!headers.ContainsKey("Cache-Control"))
            {
                headers.CacheControl = "no-store";
            }

            return Task.CompletedTask;
        });
        return next(context);
    }
}
