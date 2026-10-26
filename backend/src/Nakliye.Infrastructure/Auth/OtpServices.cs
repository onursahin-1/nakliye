using System.Globalization;
using System.Security.Cryptography;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Auth;

/// <summary>Kriptografik rastgele 6 haneli kod (000000–999999).</summary>
public sealed class RandomOtpCodeGenerator : IOtpCodeGenerator
{
    public string Generate() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6", CultureInfo.InvariantCulture);
}

/// <summary>
/// Ders projesi için sahte SMS servisi: kodu uygulama log'una yazar.
/// Canlıya çıkarken gerçek bir SMS sağlayıcısıyla (ör. Netgsm, İleti Merkezi) değiştirilir.
/// </summary>
public sealed partial class LoggingSmsSender(ILogger<LoggingSmsSender> logger) : ISmsSender
{
    public Task SendOtpAsync(string phone, string code, CancellationToken cancellationToken)
    {
        var masked = Mask(phone);
        LogCode(logger, masked, code);
        return Task.CompletedTask;
    }

    /// <summary>+905321234567 → +90532***4567</summary>
    internal static string Mask(string phone) =>
        phone.Length > 9 ? string.Concat(phone.AsSpan(0, 6), "***", phone.AsSpan(phone.Length - 4)) : "***";

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte SMS → {Phone}: doğrulama kodu {Code}")]
    private static partial void LogCode(ILogger logger, string phone, string code);
}
