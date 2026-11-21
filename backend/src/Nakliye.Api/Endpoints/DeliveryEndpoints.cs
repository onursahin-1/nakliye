using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Matching;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Jobs;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record DisputeRequest(DisputeReason Reason, string Description);

/// <summary>UC-05 ve UC-12: yükleme, yola çıkış, teslim, teslim onayı ve itiraz.</summary>
internal static class DeliveryEndpoints
{
    /// <summary>Bir fotoğraf × 10 MB + form alanları için pay.</summary>
    private const long MaxPhotoRequestBytes = 11 * 1024 * 1024;

    public static IEndpointRouteBuilder MapDeliveryEndpoints(this IEndpointRouteBuilder app)
    {
        var jobs = app.MapGroup("/jobs/{id:guid}").RequireAuthorization().WithTags("Teslim ve ödeme");

        jobs.MapPost("/loaded", (Guid id, IFormFile photo, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                WithPhotoAsync(photo, upload => service.MarkLoadedAsync(UserId(principal), id, upload, ct)))
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxPhotoRequestBytes))
            .WithSummary("Şoför yüklemeyi tamamladı (multipart/form-data: photo, JPEG veya PNG).");

        jobs.MapPost("/in-transit", (Guid id, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.StartTransitAsync(UserId(principal), id, ct))
            .WithSummary("Şoför yola çıktı.");

        jobs.MapPost("/delivered", (Guid id, IFormFile photo, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                WithPhotoAsync(photo, upload => service.MarkDeliveredAsync(UserId(principal), id, upload, ct)))
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxPhotoRequestBytes))
            .WithSummary("Şoför teslim etti (multipart/form-data: photo). İşveren 48 saat içinde onaylar ya da itiraz eder.");

        jobs.MapPost("/confirm", (Guid id, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.ConfirmAsync(UserId(principal), id, ct))
            .WithSummary("İşveren teslimi onaylar; platform payı ayrılır, kalan tutar şoföre aktarılır.");

        jobs.MapPost("/dispute", (Guid id, DisputeRequest body, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.DisputeAsync(UserId(principal), id, new DisputeInput(body.Reason, body.Description), ct))
            .WithSummary("Teslim edilmiş işte şoför ya da işveren itiraz eder; ödeme yönetici kararına kadar emanette bekler.");

        jobs.MapGet("/events/{eventId:guid}/photo", async (Guid id, Guid eventId, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
            {
                var photo = await service.ReadPhotoAsync(UserId(principal), id, eventId, ct);
                return Results.File(photo.Content, photo.ContentType);
            })
            .WithSummary("Durum geçmişindeki yükleme ya da teslim fotoğrafı; yalnızca işin tarafları görür.");

        return app;
    }

    private static async Task<JobView> WithPhotoAsync(IFormFile photo, Func<UploadedFile, Task<JobView>> action)
    {
        await using var stream = photo.OpenReadStream();
        return await action(new UploadedFile(stream, photo.Length));
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
