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

public sealed record DelayRequest(DateTimeOffset EstimatedArrival, string Reason);

/// <summary>UC-05 ve UC-12: yükleme, yola çıkış, teslim, teslim onayı ve itiraz.</summary>
internal static class DeliveryEndpoints
{
    /// <summary>Bir fotoğraf × 10 MB + form alanları için pay.</summary>
    private const long MaxPhotoRequestBytes = 11 * 1024 * 1024;

    public static IEndpointRouteBuilder MapDeliveryEndpoints(this IEndpointRouteBuilder app)
    {
        // UC-12 4a: şoför adımları isteğe bağlı ?occurredAt= ile çevrimdışı kaydedildikleri anı taşır.
        var jobs = app.MapGroup("/jobs/{id:guid}").RequireAuthorization().WithTags("Teslim ve ödeme");

        jobs.MapPost("/loaded", (Guid id, IFormFile photo, DateTimeOffset? occurredAt, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                WithPhotoAsync(photo, upload => service.MarkLoadedAsync(UserId(principal), id, upload, occurredAt, ct)))
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxPhotoRequestBytes))
            .WithSummary("Şoför yüklemeyi tamamladı (multipart/form-data: photo, JPEG veya PNG).");

        jobs.MapPost("/arrived", (Guid id, DateTimeOffset? occurredAt, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.ArriveAtPickupAsync(UserId(principal), id, occurredAt, ct))
            .WithSummary("UC-12 adım 1: şoför yükleme noktasına vardı; işverene bildirilir.");

        jobs.MapPost("/delay", (Guid id, DelayRequest body, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.ReportDelayAsync(UserId(principal), id, new DelayInput(body.EstimatedArrival, body.Reason), ct))
            .WithSummary("UC-12 3a: şoför gecikme bildirir (tahmini varış, 5–300 karakter neden); işverene bildirilir.");

        jobs.MapPost("/in-transit", (Guid id, DateTimeOffset? occurredAt, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                service.StartTransitAsync(UserId(principal), id, occurredAt, ct))
            .WithSummary("Şoför yola çıktı.");

        jobs.MapPost("/delivered", (Guid id, IFormFile photo, DateTimeOffset? occurredAt, ClaimsPrincipal principal, DeliveryService service, CancellationToken ct) =>
                WithPhotoAsync(photo, upload => service.MarkDeliveredAsync(UserId(principal), id, upload, occurredAt, ct)))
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
