using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Payments;

/// <summary>
/// Gerçek para hareketi yapmayan emanet servisi. Ders projesi kapsamında ödeme akışını
/// uçtan uca test etmek için kullanılır; yalnızca log yazar.
/// </summary>
public sealed partial class FakePaymentService(ILogger<FakePaymentService> logger) : IPaymentService
{
    public Task<string> HoldAsync(Guid jobId, decimal amount, CancellationToken cancellationToken)
    {
        var reference = $"FAKE-{jobId:N}";
        LogHold(reference, amount);
        return Task.FromResult(reference);
    }

    public Task ReleaseAsync(string holdReference, decimal driverPayout, CancellationToken cancellationToken)
    {
        LogRelease(holdReference, driverPayout);
        return Task.CompletedTask;
    }

    public Task RefundAsync(string holdReference, decimal amount, CancellationToken cancellationToken)
    {
        LogRefund(holdReference, amount);
        return Task.CompletedTask;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için {Amount} TL emanete alındı")]
    private partial void LogHold(string reference, decimal amount);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için şoföre {Amount} TL aktarıldı")]
    private partial void LogRelease(string reference, decimal amount);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte ödeme: {Reference} için işverene {Amount} TL iade edildi")]
    private partial void LogRefund(string reference, decimal amount);
}
