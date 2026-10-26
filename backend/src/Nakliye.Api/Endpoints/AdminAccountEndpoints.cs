using System.Security.Claims;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Accounts;
using Nakliye.Application.Common;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record SuspendRequest(string Reason);

public sealed record AddAdminRequest(string Phone);

public sealed record DeleteUserRequest(string Reason);

/// <summary>Yönetici paneli: kullanıcılar, askıya alma, yeniden açma, silme ve yönetici ekleme.</summary>
internal static class AdminAccountEndpoints
{
    private const int DefaultPageSize = 50;

    public static IEndpointRouteBuilder MapAdminAccountEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/admin").RequireAuthorization(AdminEndpoints.AdminPolicy).WithTags("Yönetici · Hesaplar");

        admin.MapGet("/users", ListAsync)
            .WithSummary("Kullanıcılar (silinenler hariç). role, status, q (ad, firma, telefon, VKN), page.");

        admin.MapGet("/users/{id:guid}", (Guid id, ClaimsPrincipal principal, AccountAdminService service, CancellationToken ct) =>
                service.GetAsync(ActorId(principal), id, ct))
            .WithSummary("Kullanıcının bilgileri, belgeleri ve hesap geçmişi.");

        admin.MapPost("/users/{id:guid}/suspend", (Guid id, SuspendRequest body, ClaimsPrincipal principal, AccountAdminService service, CancellationToken ct) =>
                service.SuspendAsync(ActorId(principal), id, body.Reason, ct))
            .WithSummary("Hesabı askıya alır; oturumları kapanır. Gerekçe zorunlu.");

        admin.MapPost("/users/{id:guid}/reactivate", (Guid id, ClaimsPrincipal principal, AccountAdminService service, CancellationToken ct) =>
                service.ReactivateAsync(ActorId(principal), id, ct))
            .WithSummary("Askıdaki hesabı önceki durumuna döndürür.");

        // Gerekçe gövdede gittiği için DELETE yerine POST: DELETE gövdesi birçok istemci ve vekil sunucuda düşer.
        admin.MapPost("/users/{id:guid}/delete", async (Guid id, DeleteUserRequest body, ClaimsPrincipal principal, AccountAdminService service, CancellationToken ct) =>
            {
                await service.DeleteAsync(ActorId(principal), id, body.Reason, ct);
                return Results.NoContent();
            })
            .WithSummary("Hesabı siler (anonimleştirir): kişisel bilgiler ve belgeler kaldırılır, geçmiş işler kalır. Gerekçe zorunlu.");

        admin.MapPost("/admins", (AddAdminRequest body, ClaimsPrincipal principal, AccountAdminService service, CancellationToken ct) =>
                service.AddAdminAsync(ActorId(principal), body.Phone, ct))
            .WithSummary("Yeni yönetici numarası ekler.");

        return app;
    }

    private static Task<UserListResult> ListAsync(
        string? role,
        string? status,
        string? q,
        int? page,
        ClaimsPrincipal principal,
        AccountAdminService service,
        CancellationToken ct)
    {
        _ = ActorId(principal);
        var search = new UserSearch(Parse<UserRole>(role), Parse<UserStatus>(status), q, page ?? 1, DefaultPageSize);
        return service.ListAsync(search, ct);
    }

    /// <summary>"pendingApproval" gibi metinleri enum'a çevirir; boşsa filtre yok.</summary>
    private static TEnum? Parse<TEnum>(string? value)
        where TEnum : struct, Enum
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        return Enum.TryParse<TEnum>(value, ignoreCase: true, out var parsed) && Enum.IsDefined(parsed)
            ? parsed
            : throw new AppException(AppErrorCode.Validation, "Filtre değeri geçersiz.");
    }

    private static Guid ActorId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
