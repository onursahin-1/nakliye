using System.Security.Claims;
using Nakliye.Application.Auth;
using Nakliye.Application.Common;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record OtpRequest(string Phone);

public sealed record VerifyOtpRequest(string Phone, string Code);

public sealed record RegisterRequest(string RegistrationToken, UserRole Role);

public sealed record RefreshRequest(string RefreshToken);

/// <summary>UC-07 uç noktaları. Gövdeler ve yanıtlar camelCase JSON; enum'lar metin ("driver", "pendingApproval").</summary>
internal static class AuthEndpoints
{
    public const string OtpRateLimitPolicy = "otp";

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/auth").WithTags("Kimlik doğrulama");

        auth.MapPost("/otp", (OtpRequest body, AuthService service, CancellationToken ct) =>
                service.RequestOtpAsync(body.Phone, ct))
            .RequireRateLimiting(OtpRateLimitPolicy)
            .WithSummary("Telefona 6 haneli doğrulama kodu gönderir.");

        auth.MapPost("/otp/verify", (VerifyOtpRequest body, AuthService service, CancellationToken ct) =>
                service.VerifyOtpAsync(body.Phone, body.Code, ct))
            .RequireRateLimiting(OtpRateLimitPolicy)
            .WithSummary("Kodu doğrular. Hesap varsa oturum, yoksa kayıt bileti döner.");

        auth.MapPost("/register", (RegisterRequest body, AuthService service, CancellationToken ct) =>
                service.RegisterAsync(body.RegistrationToken, body.Role, ct))
            .WithSummary("Rol seçerek hesabı açar. Hesap yönetici onayı bekler.");

        auth.MapPost("/refresh", (RefreshRequest body, AuthService service, CancellationToken ct) =>
                service.RefreshAsync(body.RefreshToken, ct))
            .WithSummary("Yenileme token'ını yenisiyle değiştirip yeni oturum döner.");

        auth.MapPost("/logout", async (RefreshRequest body, AuthService service, CancellationToken ct) =>
            {
                await service.LogoutAsync(body.RefreshToken, ct);
                return Results.NoContent();
            })
            .WithSummary("Yenileme token'ını iptal eder.");

        app.MapGet("/me", (ClaimsPrincipal principal, AuthService service, CancellationToken ct) =>
                service.GetCurrentUserAsync(CurrentUserId(principal), ct))
            .RequireAuthorization()
            .WithTags("Kimlik doğrulama")
            .WithSummary("Oturumdaki kullanıcının güncel bilgisi (onay durumu dahil).");

        return app;
    }

    private static Guid CurrentUserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
