using System.Security.Claims;
using Nakliye.Application.Common;
using Nakliye.Application.Preferences;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

/// <summary>UC-01: şoförün aracı ve yük tercihleri.</summary>
internal static class PreferencesEndpoints
{
    public static IEndpointRouteBuilder MapPreferencesEndpoints(this IEndpointRouteBuilder app)
    {
        var me = app.MapGroup("/me/preferences").RequireAuthorization().WithTags("Yük tercihleri");

        me.MapGet("/", (ClaimsPrincipal principal, PreferencesService service, CancellationToken ct) =>
                service.GetAsync(UserId(principal), ct))
            .WithSummary("Araç, yük tercihleri, ADR belgesinin durumu ve dorse–yük uyum tablosu.");

        me.MapPut("/", (PreferencesInput body, ClaimsPrincipal principal, PreferencesService service, CancellationToken ct) =>
                service.SaveAsync(UserId(principal), body, ct))
            .WithSummary("Aracı ve tercihleri kaydeder. Uyumsuz yük türü veya onaysız ADR sınıfı reddedilir.");

        me.MapPost("/preview", (PreferencesInput body, ClaimsPrincipal principal, PreferencesService service, CancellationToken ct) =>
                service.PreviewAsync(UserId(principal), body, ct))
            .WithSummary("Kaydetmeden, verilen araç ve tercihlerle yayındaki kaç ilanın uyduğunu sayar.");

        return app;
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
