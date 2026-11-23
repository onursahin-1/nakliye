using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Notifications;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

/// <summary>FR-16: bildirim kutusu ve telefonun anlık bildirim kaydı. Her kullanıcı yalnızca kendi bildirimlerini görür.</summary>
internal static class NotificationEndpoints
{
    public static IEndpointRouteBuilder MapNotificationEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/notifications").RequireAuthorization().WithTags("Bildirimler");

        group.MapGet("/", (ClaimsPrincipal principal, NotificationService service, CancellationToken ct) =>
                service.GetInboxAsync(UserId(principal), ct))
            .WithSummary("Son 50 bildirim (en yenisi önce) ve okunmamış sayısı.");

        group.MapPost("/{id:guid}/read", async (Guid id, ClaimsPrincipal principal, NotificationService service, CancellationToken ct) =>
            {
                await service.MarkReadAsync(UserId(principal), id, ct);
                return Results.NoContent();
            })
            .WithSummary("Bildirimi okundu işaretler.");

        group.MapPost("/read-all", async (ClaimsPrincipal principal, NotificationService service, CancellationToken ct) =>
            {
                await service.MarkAllReadAsync(UserId(principal), ct);
                return Results.NoContent();
            })
            .WithSummary("Tüm bildirimleri okundu işaretler.");

        group.MapPut("/push-token", async (PushTokenInput input, ClaimsPrincipal principal, NotificationService service, CancellationToken ct) =>
            {
                await service.RegisterDeviceAsync(UserId(principal), input, ct);
                return Results.NoContent();
            })
            .WithSummary("Telefonun Expo push token'ını kaydeder (girişten sonra ve token değişince).");

        group.MapPost("/push-token/remove", async (PushTokenInput input, ClaimsPrincipal principal, NotificationService service, CancellationToken ct) =>
            {
                await service.UnregisterDeviceAsync(UserId(principal), input, ct);
                return Results.NoContent();
            })
            .WithSummary("Çıkışta: bu telefona artık bildirim gönderilmez.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
