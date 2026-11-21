using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record CancelListingRequest(string Reason);

/// <summary>UC-02 ve UC-09: il/ilçe listesi, mesafe ve fiyat hesabı, ilan oluşturma, düzenleme ve iptal, işverenin ilanları.</summary>
internal static class ListingEndpoints
{
    public static IEndpointRouteBuilder MapListingEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/places", (ListingService service, HttpContext http) =>
            {
                // Liste yalnızca uygulama sürümüyle değişir; telefon bir gün önbellekte tutabilir.
                http.Response.Headers.CacheControl = "public, max-age=86400";
                return service.Provinces;
            })
            .WithTags("Yük ilanları")
            .WithSummary("81 il ve 973 ilçe; ilçe kimliği, adı, merkez koordinatı ve bölgesi.");

        var listings = app.MapGroup("/listings").RequireAuthorization().WithTags("Yük ilanları");

        listings.MapPost("/quote", (QuoteInput body, ClaimsPrincipal principal, ListingService service, CancellationToken ct) =>
                service.QuoteAsync(UserId(principal), body, ct))
            .WithSummary("Yaklaşık yol mesafesi, en kısa teslim süresi, önerilen navlun aralığı ve platform payı.");

        listings.MapPost("/", async (CreateListingInput body, ClaimsPrincipal principal, ListingService service, CancellationToken ct) =>
            {
                var result = await service.CreateAsync(UserId(principal), body, ct);
                return Results.Created($"/listings/{result.Listing.Id}", result);
            })
            .WithSummary("İlanı doğrular ve yayınlar. Yalnızca onaylı (aktif) işveren hesabı yayınlayabilir.");

        listings.MapPut("/{id:guid}", (Guid id, ReviseListingInput body, ClaimsPrincipal principal, ListingService service, CancellationToken ct) =>
                service.UpdateAsync(UserId(principal), id, body, ct))
            .WithSummary("UC-09: yayındaki ilanın tarihlerini, yükünü ve navlununu UC-02 kurallarıyla günceller (yerler değişmez); bekleyen talepler yeniden onay için kapanır. Eşleşmiş ilan 409.");

        listings.MapPost("/{id:guid}/cancel", (Guid id, CancelListingRequest body, ClaimsPrincipal principal, ListingService service, CancellationToken ct) =>
                service.CancelAsync(UserId(principal), id, body.Reason, ct))
            .WithSummary("UC-09 2a: işveren ilanı gerekçesiyle iptal eder; bekleyen talepler kapanır. Eşleşmiş ilan 409.");

        app.MapGet("/me/listings", (ClaimsPrincipal principal, ListingService service, CancellationToken ct) =>
                service.ListMineAsync(UserId(principal), ct))
            .RequireAuthorization()
            .WithTags("Yük ilanları")
            .WithSummary("İşverenin ilanları, en yenisi üstte.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
