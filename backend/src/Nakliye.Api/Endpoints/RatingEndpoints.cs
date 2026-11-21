using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Ratings;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record RatingRequest(int Overall, int Timeliness, int Communication, int Reliability, string? Comment);

/// <summary>UC-06: karşılıklı puanlama, profil puan özeti ve yöneticinin yorum gizlemesi (5a).</summary>
internal static class RatingEndpoints
{
    public static IEndpointRouteBuilder MapRatingEndpoints(this IEndpointRouteBuilder app)
    {
        var job = app.MapGroup("/jobs/{id:guid}/rating").RequireAuthorization().WithTags("Puanlama");

        job.MapGet("/", (Guid id, ClaimsPrincipal principal, RatingService service, CancellationToken ct) =>
                service.GetForJobAsync(UserId(principal), id, ct))
            .WithSummary("İşin puanlama durumu. Karşı tarafın puanı, kullanıcı kendi puanını verince ya da süre dolunca görünür.");

        job.MapPost("/", (Guid id, RatingRequest body, ClaimsPrincipal principal, RatingService service, CancellationToken ct) =>
                service.GiveAsync(UserId(principal), id, new RatingInput(body.Overall, body.Timeliness, body.Communication, body.Reliability, body.Comment), ct))
            .WithSummary("Tamamlanan işe 1–5 puan ve isteğe bağlı yorum. Her taraf bir işe bir kez, tamamlandıktan sonraki 7 gün içinde puan verir.");

        app.MapGet("/users/{id:guid}/ratings", (Guid id, RatingService service, CancellationToken ct) =>
                service.GetProfileAsync(id, ct))
            .RequireAuthorization()
            .WithTags("Puanlama")
            .WithSummary("Kullanıcının ortalama puanı, alt kriter ortalamaları ve son yorumları. Telefon numarası gösterilmez.");

        app.MapPost("/admin/ratings/{id:guid}/hide-comment", async (Guid id, RatingService service, CancellationToken ct) =>
            {
                await service.HideCommentAsync(id, ct);
                return Results.NoContent();
            })
            .RequireAuthorization(AdminEndpoints.AdminPolicy)
            .WithTags("Yönetici")
            .WithSummary("Uygunsuz yorumu gizler; puan ortalamada kalır (UC-06 5a).");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
