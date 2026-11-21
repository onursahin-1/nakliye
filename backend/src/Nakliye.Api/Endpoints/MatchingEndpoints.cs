using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record OfferRequest(Guid DriverId);

/// <summary>UC-04 ve UC-10: şoför talebi, işverenin teklifi, onay veya ret, eşleşmiş işler.</summary>
internal static class MatchingEndpoints
{
    public static IEndpointRouteBuilder MapMatchingEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/market/listings/{id:guid}/requests", async (Guid id, ClaimsPrincipal principal, JobRequestService service, CancellationToken ct) =>
            {
                var view = await service.RequestAsync(UserId(principal), id, ct);
                return Results.Created($"/me/requests/{view.Id}", view);
            })
            .RequireAuthorization()
            .WithTags("Eşleşme")
            .WithSummary("Şoför \"İşi al\" der. Yalnızca aracına, belgelerine ve tercihlerine uyan ilana; aynı saatlerde başka işi yoksa.");

        var me = app.MapGroup("/me").RequireAuthorization().WithTags("Eşleşme");

        me.MapGet("/requests", (ClaimsPrincipal principal, JobRequestService service, CancellationToken ct) =>
                service.ListMineAsync(UserId(principal), ct))
            .WithSummary("Şoförün talepleri, en yenisi önce. Kabul edilenlerde iş kimliği gelir.");

        me.MapPost("/requests/{id:guid}/withdraw", async (Guid id, ClaimsPrincipal principal, JobRequestService service, CancellationToken ct) =>
            {
                await service.WithdrawAsync(UserId(principal), id, ct);
                return Results.NoContent();
            })
            .WithSummary("Şoför, işveren onaylamadan önce talebini geri çeker.");

        me.MapGet("/jobs", (ClaimsPrincipal principal, JobService service, CancellationToken ct) =>
                service.ListMineAsync(UserId(principal), ct))
            .WithSummary("Kullanıcının şoför ya da işveren olduğu işler.");

        var requests = app.MapGroup("/listings/{listingId:guid}/requests").RequireAuthorization().WithTags("Eşleşme");

        requests.MapGet("/", (Guid listingId, ClaimsPrincipal principal, MatchService service, CancellationToken ct) =>
                service.ListForListingAsync(UserId(principal), listingId, ct))
            .WithSummary("İşverenin ilanına gelen talepler. Şoförün telefonu eşleşmeden önce gösterilmez.");

        requests.MapPost("/{requestId:guid}/approve", (Guid listingId, Guid requestId, ClaimsPrincipal principal, MatchService service, CancellationToken ct) =>
                service.ApproveAsync(UserId(principal), listingId, requestId, ct))
            .WithSummary("İşveren şoförü onaylar: iş oluşur, navlun emanete alınır, ilan kapanır, iletişim bilgileri açılır.");

        requests.MapPost("/{requestId:guid}/reject", async (Guid listingId, Guid requestId, ClaimsPrincipal principal, MatchService service, CancellationToken ct) =>
            {
                await service.RejectAsync(UserId(principal), listingId, requestId, ct);
                return Results.NoContent();
            })
            .WithSummary("İşveren talebi reddeder.");

        var offers = app.MapGroup("/listings/{listingId:guid}").RequireAuthorization().WithTags("Teklif (UC-10)");

        offers.MapGet("/candidates", (Guid listingId, ClaimsPrincipal principal, OfferService service, CancellationToken ct) =>
                service.ListCandidatesAsync(UserId(principal), listingId, ct))
            .WithSummary("İlana uyan, o tarihlerde boş, onaylı şoförler; puana göre sıralı. Telefon gösterilmez.");

        offers.MapPost("/offers", (Guid listingId, OfferRequest body, ClaimsPrincipal principal, OfferService service, CancellationToken ct) =>
                service.SendOfferAsync(UserId(principal), listingId, body.DriverId, ct))
            .WithSummary("İşveren şoföre teklif gönderir; şoför 2 saat içinde kabul ya da ret eder.");

        me.MapPost("/offers/{id:guid}/accept", (Guid id, ClaimsPrincipal principal, MatchService service, CancellationToken ct) =>
                service.AcceptOfferAsync(UserId(principal), id, ct))
            .WithSummary("Şoför teklifi kabul eder: iş oluşur, navlun emanete alınır, ilanın diğer teklifleri geri çekilir.");

        me.MapPost("/offers/{id:guid}/decline", async (Guid id, ClaimsPrincipal principal, MatchService service, CancellationToken ct) =>
            {
                await service.DeclineOfferAsync(UserId(principal), id, ct);
                return Results.NoContent();
            })
            .WithSummary("Şoför teklifi reddeder; işveren ilan detayında görür.");

        app.MapGet("/jobs/{id:guid}", (Guid id, ClaimsPrincipal principal, JobService service, CancellationToken ct) =>
                service.GetAsync(UserId(principal), id, ct))
            .RequireAuthorization()
            .WithTags("Eşleşme")
            .WithSummary("Eşleşmiş iş: açık adresler ve iki tarafın iletişim bilgisi. Yalnızca işin tarafları görür.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
