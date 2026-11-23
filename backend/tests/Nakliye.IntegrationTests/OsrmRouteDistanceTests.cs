using System.Net;
using System.Text;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Nakliye.Domain.Common;
using Nakliye.Infrastructure.Routing;

namespace Nakliye.IntegrationTests;

/// <summary>FR-06: OSRM karayolu mesafesi ve yedek tahmin (NFR-08). Ağ gerektirmez; OSRM yanıtları taklit edilir.</summary>
public sealed class OsrmRouteDistanceTests
{
    // Nilüfer (Bursa) → Sincan (Ankara): kuş uçuşu ≈ 306 km.
    private static readonly NetTopologySuite.Geometries.Point Nilufer = Geo.At(40.2156, 28.9408);
    private static readonly NetTopologySuite.Geometries.Point Sincan = Geo.At(39.9659, 32.5627);

    private sealed class FakeOsrm(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        public List<Uri> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!);
            return respond(request, cancellationToken);
        }
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static (OsrmRouteDistance Service, FakeOsrm Handler, IDisposable Owned) Create(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond,
        int timeoutSeconds = 3)
    {
        var handler = new FakeOsrm(respond);
        var http = new HttpClient(handler);
        var cache = new MemoryCache(new MemoryCacheOptions());
        var options = new RoutingOptions { Provider = "Osrm", OsrmBaseUrl = new Uri("https://osrm.test/"), TimeoutSeconds = timeoutSeconds };
        var service = new OsrmRouteDistance(http, options, cache, NullLogger<OsrmRouteDistance>.Instance);
        return (service, handler, new Owned(http, cache));
    }

    private sealed class Owned(HttpClient http, MemoryCache cache) : IDisposable
    {
        public void Dispose()
        {
            http.Dispose();
            cache.Dispose();
        }
    }

    [Fact]
    public async Task RoadDistance_ComesFromOsrm_AndIsCached()
    {
        var (service, handler, owned) = Create((_, _) => Task.FromResult(Json("""{"code":"Ok","routes":[{"distance":384712.4,"duration":15000}]}""")));
        using var resources = owned;

        var first = await service.MeasureAsync(Nilufer, Sincan, CancellationToken.None);
        var second = await service.MeasureAsync(Nilufer, Sincan, CancellationToken.None);

        Assert.Equal(384.7m, first.RoadKm);
        Assert.Equal("road", first.Method);
        Assert.InRange(first.StraightKm, 300m, 312m);
        Assert.Equal(first, second);
        var request = Assert.Single(handler.Requests);
        // OSRM boylam,enlem sırası ister.
        Assert.Equal("/route/v1/driving/28.9408,40.2156;32.5627,39.9659", request.AbsolutePath);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, """{"code":"Ok","routes":[{"distance":384712}]}""")]
    [InlineData(HttpStatusCode.OK, """{"code":"NoRoute","routes":[]}""")]
    [InlineData(HttpStatusCode.OK, """{"code":"Ok","routes":[]}""")]
    [InlineData(HttpStatusCode.OK, "bozuk yanıt")]
    [InlineData(HttpStatusCode.OK, """{"code":"Ok","routes":[{"distance":1000}]}""")]
    public async Task UnusableAnswer_FallsBackToTheStraightLineEstimate(HttpStatusCode status, string body)
    {
        var (service, _, owned) = Create((_, _) => Task.FromResult(Json(body, status)));
        using var resources = owned;

        var result = await service.MeasureAsync(Nilufer, Sincan, CancellationToken.None);

        Assert.Equal(StraightLineRouteDistance.MethodName, result.Method);
        Assert.Equal(decimal.Round(result.StraightKm * StraightLineRouteDistance.RoadFactor, 1), result.RoadKm);
    }

    [Fact]
    public async Task Unreachable_OrSlowServer_DoesNotBlockTheListingForm()
    {
        var (down, _, ownedDown) = Create((_, _) => throw new HttpRequestException("bağlantı reddedildi"));
        using var downResources = ownedDown;
        var (slow, _, ownedSlow) = Create(
            async (_, token) =>
            {
                await Task.Delay(TimeSpan.FromSeconds(30), token);
                return Json("""{"code":"Ok","routes":[{"distance":384712}]}""");
            },
            timeoutSeconds: 1);
        using var slowResources = ownedSlow;

        var started = DateTimeOffset.UtcNow;
        var whenDown = await down.MeasureAsync(Nilufer, Sincan, CancellationToken.None);
        var whenSlow = await slow.MeasureAsync(Nilufer, Sincan, CancellationToken.None);

        Assert.Equal(StraightLineRouteDistance.MethodName, whenDown.Method);
        Assert.Equal(StraightLineRouteDistance.MethodName, whenSlow.Method);
        Assert.True(DateTimeOffset.UtcNow - started < TimeSpan.FromSeconds(10));
    }

    /// <summary>İstek iptal edildiyse (kullanıcı ekrandan çıktı) tahmin dönülmez; iptal yukarı iletilir.</summary>
    [Fact]
    public async Task CallerCancellation_IsNotSwallowed()
    {
        var (service, _, owned) = Create(async (_, token) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), token);
            return Json("{}");
        });
        using var resources = owned;
        using var cancel = new CancellationTokenSource(TimeSpan.FromMilliseconds(200));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => service.MeasureAsync(Nilufer, Sincan, cancel.Token));
    }
}
