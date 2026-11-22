using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Profiles;
using Nakliye.Application.Ratings;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record RatingRequest(int Overall, int Timeliness, int Communication, int Reliability, string? Comment);

/// <summary>UC-06 ve UC-15: karşılıklı puanlama, profil ve yöneticinin yorum gizlemesi (5a).</summary>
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

        app.MapGet("/users/{id:guid}/profile", (Guid id, ClaimsPrincipal principal, ProfileService service, CancellationToken ct) =>
                service.GetAsync(UserId(principal), id, ct))
            .RequireAuthorization()
            .WithTags("Puanlama")
            .WithSummary("UC-15: doğrulanmış belgeler, üyelik süresi, tamamlanan iş, puanlar ve yorumlar. Telefon ve plaka gösterilmez.");

        var admin = app.MapGroup("/admin").RequireAuthorization(AdminEndpoints.AdminPolicy).WithTags("Yönetici");

        admin.MapGet("/users/{id:guid}/ratings", (Guid id, RatingService service, CancellationToken ct) =>
                service.ListForModerationAsync(id, ct))
            .WithSummary("Kullanıcının aldığı puanlar ve yorumlar; gizlenmiş yorumlar da görünür (UC-06 5a).");

        admin.MapPost("/ratings/{id:guid}/hide-comment", (Guid id, RatingService service, CancellationToken ct) =>
                service.HideCommentAsync(id, ct))
            .WithSummary("Uygunsuz yorumu gizler; puan ortalamada kalır (UC-06 5a).");

        admin.MapPost("/ratings/{id:guid}/show-comment", (Guid id, RatingService service, CancellationToken ct) =>
                service.ShowCommentAsync(id, ct))
            .WithSummary("Yanlışlıkla gizlenen yorumu yeniden yayınlar.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
