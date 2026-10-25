using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Nakliye.Application.Common;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Endpoints;

public sealed record ProfileRequest(string FullName, string? CompanyName, string? TaxNumber);

/// <summary>UC-07 adım 5–7: bilgiler, belgeler ve başvuru. Hepsi oturum açmış kullanıcının kendi kaydı üzerinde çalışır.</summary>
internal static class OnboardingEndpoints
{
    /// <summary>İki dosya × 10 MB + form alanları için pay.</summary>
    private const long MaxUploadRequestBytes = 21 * 1024 * 1024;

    public static IEndpointRouteBuilder MapOnboardingEndpoints(this IEndpointRouteBuilder app)
    {
        var me = app.MapGroup("/me").RequireAuthorization().WithTags("Başvuru ve belgeler");

        me.MapGet("/onboarding", (ClaimsPrincipal principal, OnboardingService service, CancellationToken ct) =>
                service.GetAsync(UserId(principal), ct))
            .WithSummary("Belge ekranının durumu: istenen belgeler, yüklenenler, eksikler.");

        me.MapPut("/profile", (ProfileRequest body, ClaimsPrincipal principal, OnboardingService service, CancellationToken ct) =>
                service.UpdateProfileAsync(UserId(principal), new ProfileInput(body.FullName, body.CompanyName, body.TaxNumber), ct))
            .WithSummary("Şoför: ad soyad. İşveren: yetkili kişi, firma unvanı ve VKN.");

        me.MapPost("/documents/{type}", UploadAsync)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxUploadRequestBytes))
            .WithSummary("Belge yükler (multipart/form-data: files 1–2 adet, validUntil yyyy-MM-dd isteğe bağlı).");

        me.MapGet("/documents/{id:guid}/files/{index:int}", ReadFileAsync)
            .WithSummary("Kendi belgenin dosyası (şifresi çözülmüş).");

        me.MapPost("/submit", (ClaimsPrincipal principal, OnboardingService service, CancellationToken ct) =>
                service.SubmitAsync(UserId(principal), ct))
            .WithSummary("Başvuruyu yönetici incelemesine gönderir.");

        return app;
    }

    private static async Task<DocumentInfo> UploadAsync(
        string type,
        [FromForm] string? validUntil,
        IFormFileCollection files,
        ClaimsPrincipal principal,
        OnboardingService service,
        CancellationToken ct)
    {
        var streams = files.Select(file => file.OpenReadStream()).ToList();
        try
        {
            var uploads = files.Select((file, i) => new UploadedFile(streams[i], file.Length)).ToList();
            return await service.UploadDocumentAsync(UserId(principal), ParseType(type), ParseDate(validUntil), uploads, ct);
        }
        finally
        {
            foreach (var stream in streams)
            {
                await stream.DisposeAsync();
            }
        }
    }

    private static async Task<IResult> ReadFileAsync(
        Guid id,
        int index,
        ClaimsPrincipal principal,
        OnboardingService service,
        HttpContext context,
        CancellationToken ct)
    {
        var (content, contentType) = await service.ReadOwnFileAsync(UserId(principal), id, index, ct);

        // Kişisel belge: ara sunucular ve tarayıcı önbelleğe almasın.
        context.Response.Headers.CacheControl = "no-store";
        return Results.File(content, contentType);
    }

    /// <summary>"driverLicense", "DriverLicense" veya "driver-license" kabul edilir.</summary>
    private static DocumentType ParseType(string value) =>
        Enum.TryParse<DocumentType>(value.Replace("-", string.Empty, StringComparison.Ordinal), ignoreCase: true, out var type)
        && Enum.IsDefined(type)
            ? type
            : throw new AppException(AppErrorCode.Validation, "Bilinmeyen belge türü.");

    private static DateOnly? ParseDate(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        return DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date
            : throw new AppException(AppErrorCode.Validation, "Geçerlilik tarihi okunamadı.");
    }

    private static Guid UserId(ClaimsPrincipal principal) =>
        JwtTokenIssuer.ReadUserId(principal)
        ?? throw new AppException(AppErrorCode.Unauthorized, "Oturum bilgisi okunamadı.");
}
