using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace Nakliye.Api.Realtime;

/// <summary>
/// WebSocket bağlantısı Authorization başlığı taşıyamaz: erişim token'ı yalnızca anlık olay kanalında
/// <c>access_token</c> sorgu parametresinden okunur. Diğer uçlar sorgudaki token'ı kabul etmez.
/// </summary>
public static class HubAccessToken
{
    public static Task ReadAsync(MessageReceivedContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        var token = context.Request.Query["access_token"].ToString();
        if (token.Length > 0 && context.HttpContext.Request.Path.StartsWithSegments(EventsHub.Path, StringComparison.Ordinal))
        {
            context.Token = token;
        }

        return Task.CompletedTask;
    }
}
