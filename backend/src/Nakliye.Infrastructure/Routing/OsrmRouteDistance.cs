using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;
using NetTopologySuite.Geometries;

namespace Nakliye.Infrastructure.Routing;

/// <summary>
/// FR-06: OSRM (teknoloji kararı) ile karayolu mesafesi. OSRM'e ulaşılamazsa, zaman aşımı olursa ya da yanıt mantıksızsa
/// (yol mesafesi kuş uçuşundan kısa) kuş uçuşu × 1,25 tahmine dönülür; ilan oluşturma hiçbir zaman servis yüzünden durmaz.
/// Aynı nokta çifti bir saat önbellekte tutulur (ilan formu her adımda yeniden sorar).
/// Not: OSRM'in "driving" profili otomobil içindir; tır yasaklarını ve köprü/tünel sınırlarını bilmez.
/// </summary>
public sealed partial class OsrmRouteDistance(
    HttpClient http,
    RoutingOptions options,
    IMemoryCache cache,
    ILogger<OsrmRouteDistance> logger) : IRouteDistance
{
    public const string MethodName = "road";

    private static readonly TimeSpan CacheFor = TimeSpan.FromHours(1);

    private readonly StraightLineRouteDistance _fallback = new();

    public async Task<RouteDistance> MeasureAsync(Point origin, Point destination, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(origin);
        ArgumentNullException.ThrowIfNull(destination);
        var estimate = await _fallback.MeasureAsync(origin, destination, cancellationToken);
        var key = CacheKey(origin, destination);
        if (cache.TryGetValue(key, out RouteDistance? cached) && cached is not null)
        {
            return cached;
        }

        var roadKm = await FetchRoadKmAsync(origin, destination, cancellationToken);
        if (roadKm is not { } road || road < estimate.StraightKm)
        {
            return estimate;
        }

        var measured = new RouteDistance(estimate.StraightKm, Math.Max(1m, road), MethodName);
        cache.Set(key, measured, CacheFor);
        return measured;
    }

    /// <summary>Karayolu mesafesi (km, bir ondalık) ya da servis kullanılamıyorsa null.</summary>
    private async Task<decimal?> FetchRoadKmAsync(Point origin, Point destination, CancellationToken cancellationToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, options.TimeoutSeconds)));
        try
        {
            using var response = await http.GetAsync(RouteUri(options.OsrmBaseUrl, origin, destination), timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                var status = (int)response.StatusCode;
                LogUnavailable(logger, status);
                return null;
            }

            await using var body = await response.Content.ReadAsStreamAsync(timeout.Token);
            using var document = await JsonDocument.ParseAsync(body, cancellationToken: timeout.Token);
            return ReadRoadKm(document.RootElement);
        }
        catch (Exception error) when (error is HttpRequestException or JsonException || (error is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            LogFailed(logger, error);
            return null;
        }
    }

    /// <summary>OSRM koordinatları boylam,enlem sırasıyla ister.</summary>
    internal static Uri RouteUri(Uri baseUrl, Point origin, Point destination)
    {
        ArgumentNullException.ThrowIfNull(baseUrl);
        var path = string.Create(
            CultureInfo.InvariantCulture,
            $"route/v1/driving/{origin.X:0.######},{origin.Y:0.######};{destination.X:0.######},{destination.Y:0.######}?overview=false&alternatives=false&steps=false");
        return new Uri(new Uri(baseUrl.ToString().TrimEnd('/') + "/"), path);
    }

    /// <summary>{"code":"Ok","routes":[{"distance": metre}]} → km. Başka her yanıt null.</summary>
    internal static decimal? ReadRoadKm(JsonElement root)
    {
        if (!root.TryGetProperty("code", out var code) || code.GetString() != "Ok")
        {
            return null;
        }

        if (!root.TryGetProperty("routes", out var routes) || routes.ValueKind != JsonValueKind.Array || routes.GetArrayLength() == 0)
        {
            return null;
        }

        return routes[0].TryGetProperty("distance", out var meters) && meters.TryGetDecimal(out var value) && value >= 0
            ? decimal.Round(value / 1000m, 1)
            : null;
    }

    // ~100 m hassasiyetle: aynı ilçe merkezi ve aynı iğne aynı anahtarı üretir.
    private static string CacheKey(Point origin, Point destination) =>
        string.Create(CultureInfo.InvariantCulture, $"osrm:{origin.Y:0.000},{origin.X:0.000}:{destination.Y:0.000},{destination.X:0.000}");

    [LoggerMessage(Level = LogLevel.Warning, Message = "OSRM yanıt vermedi (HTTP {Status}); kuş uçuşu tahmin kullanıldı.")]
    private static partial void LogUnavailable(ILogger logger, int status);

    [LoggerMessage(Level = LogLevel.Warning, Message = "OSRM'e ulaşılamadı; kuş uçuşu tahmin kullanıldı.")]
    private static partial void LogFailed(ILogger logger, Exception error);
}
