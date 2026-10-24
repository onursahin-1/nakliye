using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

public enum PaymentType
{
    /// <summary>UC-04: navlun emanete alındı.</summary>
    Hold = 0,

    /// <summary>UC-05: şoföre aktarıldı.</summary>
    Release = 1,

    /// <summary>UC-14: işverene iade edildi.</summary>
    Refund = 2,
}

/// <summary>Emanet hesabındaki her para hareketinin kaydı. Ödeme servisinin döndürdüğü referansı saklar.</summary>
public sealed class Payment : Entity
{
    private Payment(Guid id, Guid jobId, PaymentType type, decimal amount, string reference, DateTimeOffset now)
        : base(id)
    {
        JobId = jobId;
        Type = type;
        Amount = amount;
        Reference = reference;
        CreatedAt = now;
    }

    private Payment()
    {
    }

    public Guid JobId { get; private set; }

    public PaymentType Type { get; private set; }

    public decimal Amount { get; private set; }

    public string Reference { get; private set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; private set; }

    public static Payment Record(Guid jobId, PaymentType type, decimal amount, string reference, DateTimeOffset now) =>
        new(Guid.NewGuid(), Guard.NotEmpty(jobId, "İş"), type, Guard.Positive(amount, "Tutar"), Guard.NotBlank(reference, "Ödeme referansı", 100), now);
}
