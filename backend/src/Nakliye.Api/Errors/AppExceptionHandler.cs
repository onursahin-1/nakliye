using System.Globalization;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Nakliye.Application.Common;
using Nakliye.Domain.Common;

namespace Nakliye.Api.Errors;

/// <summary>
/// Uygulama ve alan hatalarını RFC 9457 ProblemDetails yanıtına çevirir.
/// Mobil uygulama mesajı doğrudan gösterebilir; "code" alanıyla hata türünü ayırt eder.
/// </summary>
internal sealed class AppExceptionHandler(IProblemDetailsService problemDetails) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var problem = exception switch
        {
            AppException app => Create(StatusFor(app.Code), app.Message, ToCode(app.Code), app.RetryAt),
            DomainException domain => Create(StatusCodes.Status400BadRequest, domain.Message, "validation", null),
            BadHttpRequestException bad => Create(bad.StatusCode, "İstek okunamadı.", "bad_request", null),
            FileNotFoundException => Create(StatusCodes.Status404NotFound, "Dosya bulunamadı.", "not_found", null),
            _ => null,
        };

        if (problem is null)
        {
            return false;
        }

        httpContext.Response.StatusCode = problem.Status!.Value;
        if (problem.Extensions.TryGetValue("retryAt", out var retryAt) && retryAt is DateTimeOffset at)
        {
            var seconds = Math.Max(1, (int)Math.Ceiling((at - DateTimeOffset.UtcNow).TotalSeconds));
            httpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
        }

        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        });
    }

    internal static int StatusFor(AppErrorCode code) => code switch
    {
        AppErrorCode.Validation => StatusCodes.Status400BadRequest,
        AppErrorCode.Unauthorized => StatusCodes.Status401Unauthorized,
        AppErrorCode.Forbidden => StatusCodes.Status403Forbidden,
        AppErrorCode.NotFound => StatusCodes.Status404NotFound,
        AppErrorCode.Conflict => StatusCodes.Status409Conflict,
        AppErrorCode.Locked => StatusCodes.Status423Locked,
        AppErrorCode.TooManyRequests => StatusCodes.Status429TooManyRequests,
        AppErrorCode.ServiceUnavailable => StatusCodes.Status503ServiceUnavailable,
        _ => StatusCodes.Status500InternalServerError,
    };

    /// <summary>TooManyRequests → "too_many_requests"</summary>
    private static string ToCode(AppErrorCode code) =>
        string.Concat(code.ToString().Select((c, i) => i > 0 && char.IsUpper(c) ? "_" + char.ToLowerInvariant(c) : char.ToLowerInvariant(c).ToString()));

    private static ProblemDetails Create(int status, string detail, string code, DateTimeOffset? retryAt)
    {
        var problem = new ProblemDetails { Status = status, Detail = detail };
        problem.Extensions["code"] = code;
        if (retryAt is not null)
        {
            problem.Extensions["retryAt"] = retryAt.Value;
        }

        return problem;
    }
}
