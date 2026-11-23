using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Nakliye.Application.Common;
using Nakliye.Application.Messaging;
using Nakliye.Application.Onboarding;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

/// <summary>UC-13: iş üzerinden yazışma; UC-14 adım 5'te yönetici yazışmayı kanıt olarak görür.</summary>
internal static class MessageEndpoints
{
    /// <summary>Bir fotoğraf × 10 MB + form alanları için pay.</summary>
    private const long MaxPhotoRequestBytes = 11 * 1024 * 1024;

    public static IEndpointRouteBuilder MapMessageEndpoints(this IEndpointRouteBuilder app)
    {
        var job = app.MapGroup("/jobs/{id:guid}/messages").RequireAuthorization().WithTags("Mesajlaşma");

        job.MapGet("/", (Guid id, ClaimsPrincipal principal, MessageService service, CancellationToken ct) =>
                service.GetAsync(UserId(principal), id, ct))
            .WithSummary("İşin yazışması; karşı tarafın mesajları okundu olur. İptal edilmiş ya da 30 günü geçmiş işte salt okunur.");

        job.MapPost("/", SendAsync)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxPhotoRequestBytes))
            .WithSummary("Mesaj gönderir (multipart/form-data: text, isteğe bağlı photo). Ödeme bilgisi varsa paymentWarning döner.");

        job.MapGet("/{messageId:guid}/photo", async (Guid id, Guid messageId, ClaimsPrincipal principal, MessageService service, CancellationToken ct) =>
            {
                var photo = await service.ReadPhotoAsync(UserId(principal), id, messageId, ct);
                return Results.File(photo.Content, photo.ContentType);
            })
            .WithSummary("Mesaj fotoğrafı; yalnızca işin tarafları görür.");

        var admin = app.MapGroup("/admin/disputes/{jobId:guid}/messages").RequireAuthorization(AdminEndpoints.AdminPolicy).WithTags("Yönetici · İtirazlar");

        admin.MapGet("/", (Guid jobId, MessageService service, CancellationToken ct) => service.GetForDisputeAsync(jobId, ct))
            .WithSummary("İtirazdaki işin yazışması (UC-14 adım 5).");

        admin.MapGet("/{messageId:guid}/photo", async (Guid jobId, Guid messageId, MessageService service, CancellationToken ct) =>
            {
                var photo = await service.ReadPhotoForDisputeAsync(jobId, messageId, ct);
                return Results.File(photo.Content, photo.ContentType);
            })
            .WithSummary("İtirazdaki işin mesaj fotoğrafı.");

        return app;
    }

    private static async Task<IResult> SendAsync(
        Guid id,
        [FromForm] string text,
        IFormFile? photo,
        ClaimsPrincipal principal,
        MessageService service,
        CancellationToken ct)
    {
        if (photo is null)
        {
            return Results.Ok(await service.SendAsync(UserId(principal), id, text, null, ct));
        }

        await using var stream = photo.OpenReadStream();
        return Results.Ok(await service.SendAsync(UserId(principal), id, text, new UploadedFile(stream, photo.Length), ct));
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
