using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Nakliye.Application.Common;
using Nakliye.Application.Disputes;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Jobs;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record DisputeDecisionRequest(DisputeDecision Decision, decimal? DriverAmount, string Reason);

/// <summary>UC-14: itiraza yanıt (adım 4), geri çekme (2a) ve yönetici kararı (adım 5–7).</summary>
internal static class DisputeEndpoints
{
    /// <summary>Bir fotoğraf × 10 MB + form alanları için pay.</summary>
    private const long MaxPhotoRequestBytes = 11 * 1024 * 1024;

    public static IEndpointRouteBuilder MapDisputeEndpoints(this IEndpointRouteBuilder app)
    {
        var job = app.MapGroup("/jobs/{id:guid}/dispute").RequireAuthorization().WithTags("İtiraz");

        job.MapPost("/respond", RespondAsync)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxPhotoRequestBytes))
            .WithSummary("Karşı taraf itiraza yanıt verir (multipart/form-data: text, isteğe bağlı photo).");

        job.MapPost("/withdraw", (Guid id, ClaimsPrincipal principal, DisputeService service, CancellationToken ct) =>
                service.WithdrawAsync(UserId(principal), id, ct))
            .WithSummary("Taraflar anlaştı: itirazı açan geri çeker, ödeme şoföre aktarılır.");

        var admin = app.MapGroup("/admin/disputes").RequireAuthorization(AdminEndpoints.AdminPolicy).WithTags("Yönetici · İtirazlar");

        admin.MapGet("/", (DisputeService service, CancellationToken ct) => service.ListOpenAsync(ct))
            .WithSummary("Karar bekleyen itirazlar, en eskisi önce.");

        admin.MapGet("/{jobId:guid}", (Guid jobId, DisputeService service, CancellationToken ct) => service.GetAsync(jobId, ct))
            .WithSummary("İş, iki taraf, itiraz ve durum geçmişi.");

        admin.MapGet("/{jobId:guid}/events/{eventId:guid}/photo", async (Guid jobId, Guid eventId, DisputeService service, CancellationToken ct) =>
            {
                var photo = await service.ReadPhotoAsync(jobId, eventId, ct);
                return Results.File(photo.Content, photo.ContentType);
            })
            .WithSummary("Durum geçmişindeki yükleme, teslim ya da itiraz fotoğrafı.");

        admin.MapPost("/{jobId:guid}/decision", (Guid jobId, DisputeDecisionRequest body, ClaimsPrincipal principal, DisputeService service, CancellationToken ct) =>
                service.DecideAsync(UserId(principal), jobId, new DisputeDecisionInput(body.Decision, body.DriverAmount, body.Reason), ct))
            .WithSummary("Karar: tamamı şoföre, kısmi ödeme ya da işverene iade. Para emanetten çıkar, iş tamamlanır.");

        return app;
    }

    private static async Task<IResult> RespondAsync(
        Guid id,
        [FromForm] string text,
        IFormFile? photo,
        ClaimsPrincipal principal,
        DisputeService service,
        CancellationToken ct)
    {
        if (photo is null)
        {
            return Results.Ok(await service.RespondAsync(UserId(principal), id, text, null, ct));
        }

        await using var stream = photo.OpenReadStream();
        return Results.Ok(await service.RespondAsync(UserId(principal), id, text, new UploadedFile(stream, photo.Length), ct));
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
