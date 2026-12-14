using System.Security.Claims;
using Nakliye.Application.Admin;
using Nakliye.Application.Auth;
using Nakliye.Application.Common;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record DecisionItemRequest(DocumentType Type, bool Approve, string? Reason);

public sealed record DecisionRequest(IReadOnlyList<DecisionItemRequest> Decisions);

/// <summary>UC-08 yönetici paneli uç noktaları. Giriş dışındakiler yalnızca "admin" rolündeki oturumlara açık.</summary>
internal static class AdminEndpoints
{
    public const string AdminPolicy = "admin";

    public static IEndpointRouteBuilder MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/admin/auth/otp/verify", (VerifyOtpRequest body, AuthService service, CancellationToken ct) =>
                service.VerifyAdminOtpAsync(body.Phone, body.Code, ct))
            .RequireRateLimiting(AuthEndpoints.OtpRateLimitPolicy)
            .WithTags("Yönetici")
            .WithSummary("Yönetim paneline giriş: kodu doğrular, numara yönetici değilse 403 döner. Kod /auth/otp ile istenir.");

        var admin = app.MapGroup("/admin").RequireAuthorization(AdminPolicy).WithTags("Yönetici");

        admin.MapGet("/summary", (AdminSummaryService service, CancellationToken ct) => service.TodayAsync(ct))
            .WithSummary("Panel özeti: bugün (Türkiye saati) verilen başvuru ve itiraz kararları, emanette bekleyen tutar ve iş sayısı.");

        admin.MapGet("/applications", (AdminReviewService service, CancellationToken ct) => service.ListPendingAsync(ct))
            .WithSummary("Karar bekleyen başvurular, en uzun bekleyen önce.");

        admin.MapGet("/applications/{userId:guid}", (Guid userId, AdminReviewService service, CancellationToken ct) =>
                service.GetAsync(userId, ct))
            .WithSummary("Başvurunun bilgileri, belgeleri ve karar geçmişi.");

        admin.MapGet("/documents/{id:guid}/files/{index:int}", ReadFileAsync)
            .WithSummary("Başvuru belgesinin dosyası (şifresi çözülmüş).");

        admin.MapPost("/applications/{userId:guid}/decision", DecideAsync)
            .WithSummary("Bekleyen her belge için onay/ret kararı. Hepsi onaylıysa hesap açılır, ret varsa başvuru reddedilir.");

        return app;
    }

    private static Task<DecisionResult> DecideAsync(
        Guid userId,
        DecisionRequest body,
        ClaimsPrincipal principal,
        AdminReviewService service,
        CancellationToken ct)
    {
        var decisions = (body.Decisions ?? []).Select(d => new DocumentDecision(d.Type, d.Approve, d.Reason)).ToList();
        return service.DecideAsync(AdminId(principal), userId, decisions, ct);
    }

    private static async Task<IResult> ReadFileAsync(int index, Guid id, AdminReviewService service, HttpContext context, CancellationToken ct)
    {
        var (content, contentType) = await service.ReadFileAsync(id, index, ct);

        // Kişisel belge: ara sunucular ve tarayıcı önbelleğe almasın.
        context.Response.Headers.CacheControl = "no-store";
        return Results.File(content, contentType);
    }

    private static Guid AdminId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
