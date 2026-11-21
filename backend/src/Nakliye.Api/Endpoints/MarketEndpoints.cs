using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Market;
using Nakliye.Domain.Common;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

/// <summary>UC-03: şoförün güzergahına göre yük araması ve ilan detayı.</summary>
internal static class MarketEndpoints
{
    public static IEndpointRouteBuilder MapMarketEndpoints(this IEndpointRouteBuilder app)
    {
        var market = app.MapGroup("/market").RequireAuthorization().WithTags("Yük pazarı");

        market.MapGet("/listings", ([AsParameters] MarketQueryString query, ClaimsPrincipal principal, MarketService service, CancellationToken ct) =>
                service.SearchAsync(UserId(principal), query.ToInput(), ct))
            .WithSummary("Başlangıcın (ve seçildiyse varışın) çevresindeki yayındaki ilanlar; şoförün aracına ve tercihlerine uyanlar işaretlenir.");

        market.MapGet("/listings/{id:guid}", (Guid id, double? originLat, double? originLng, ClaimsPrincipal principal, MarketService service, CancellationToken ct) =>
                service.DetailAsync(UserId(principal), id, Origin(originLat, originLng), ct))
            .WithSummary("İlan detayı: şoföre geçecek tutar, uygunluk kontrolleri ve dönüş yükü önerileri. Açık adres eşleşmeden önce gösterilmez.");

        app.MapGet("/jobs/{id:guid}/return-loads", (Guid id, ClaimsPrincipal principal, MarketService service, CancellationToken ct) =>
                service.ReturnLoadsForJobAsync(UserId(principal), id, ct))
            .RequireAuthorization()
            .WithTags("Yük pazarı")
            .WithSummary("UC-11: şoförün devam eden işinin teslim noktasından çıkan, teslimden sonra yüklenecek ve ona uyan ilanlar.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");

    private static NetTopologySuite.Geometries.Point? Origin(double? latitude, double? longitude)
    {
        if (latitude is not { } lat || longitude is not { } lng)
        {
            return null;
        }

        try
        {
            return Geo.At(lat, lng);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Validation, error.Message, innerException: error);
        }
    }
}

/// <summary>GET /market/listings sorgu parametreleri.</summary>
internal sealed record MarketQueryString(
    double OriginLat,
    double OriginLng,
    int RadiusKm,
    double? DestLat,
    double? DestLng,
    int? DestRadiusKm,
    string? DestProvince,
    DateTimeOffset From,
    DateTimeOffset Until,
    bool? MatchOnly,
    string? Sort)
{
    public MarketSearchInput ToInput() => new(
        OriginLat,
        OriginLng,
        RadiusKm,
        DestLat,
        DestLng,
        DestRadiusKm,
        DestProvince,
        From,
        Until,
        MatchOnly ?? true,
        ParseSort(Sort));

    private static MarketSort ParseSort(string? sort) =>
        string.IsNullOrWhiteSpace(sort)
            ? MarketSort.Nearest
            : Enum.TryParse<MarketSort>(sort, ignoreCase: true, out var value) && Enum.IsDefined(value)
                ? value
                : throw new AppException(AppErrorCode.Validation, "Sıralama geçersiz.");
}
