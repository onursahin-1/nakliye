using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Payments;

/// <summary>
/// Gerçek para hareketi yapmayan emanet servisi. Ders projesi kapsamında ödeme akışını
/// uçtan uca test etmek için kullanılır; yalnızca log yazar.
/// </summary>
public sealed partial class FakePaymentService(ILogger<FakePaymentService> logger) : IPaymentService
{
    // Gerçek sağlayıcıdaki idempotency anahtarının karşılığı: (emanet, işlem) bir kez uygulanır.
    private readonly ConcurrentDictionary<string, decimal> _applied = new(StringComparer.Ordinal);

    public Task<string> HoldAsync(Guid jobId, decimal amount, CancellationToken cancellationToken)
    {
        var reference = $"FAKE-{jobId:N}";
        LogHold(reference, amount);
        return Task.FromResult(reference);
    }

    public Task ReleaseAsync(string holdReference, decimal driverPayout, CancellationToken cancellationToken)
    {
        if (_applied.TryAdd($"{holdReference}:release", driverPayout))
        {
            LogRelease(holdReference, driverPayout);
        }
        else
        {
            LogRepeated(holdReference);
        }

        return Task.CompletedTask;
    }

    public Task RefundAsync(string holdReference, decimal amount, CancellationToken cancellationToken)
    {
        if (_applied.TryAdd($"{holdReference}:refund", amount))
        {
            LogRefund(holdReference, amount);
        }
        else
        {
            LogRepeated(holdReference);
        }

        return Task.CompletedTask;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Sahte ödeme: {Reference} için aynı işlem ikinci kez istendi; para hareket etmedi")]
    private partial void LogRepeated(string reference);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için {Amount} TL emanete alındı")]
    private partial void LogHold(string reference, decimal amount);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için şoföre {Amount} TL aktarıldı")]
    private partial void LogRelease(string reference, decimal amount);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için işverene {Amount} TL iade edildi")]
    private partial void LogRefund(string reference, decimal amount);
}
