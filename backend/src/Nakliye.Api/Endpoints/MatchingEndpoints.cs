using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

/// <summary>UC-04: şoför talebi, işverenin onayı veya reddi, eşleşmiş işler.</summary>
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
