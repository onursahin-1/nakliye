using Microsoft.EntityFrameworkCore;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Jobs;

namespace Nakliye.Infrastructure.Persistence;

/// <summary>Navlunu emanette bekleyen bir iş: emanete alınmış, ödemesi ya da iadesi yapılmamış.</summary>
internal sealed class HeldJob
{
    public Guid JobId { get; init; }

    public Guid ShipperId { get; init; }

    public Guid DriverId { get; init; }

    public decimal Amount { get; init; }
}

internal static class Escrow
{
    /// <summary>
    /// Emanetteki işler: "Hold" kaydı olan, "Release" ya da "Refund" kaydı olmayan ve iptal edilmemiş işler.
    /// Kısmi ödemede hem ödeme hem iade yazıldığı için iş emanetten çıkmış sayılır.
    /// </summary>
    public static IQueryable<HeldJob> HeldJobs(AppDbContext db) =>
        from job in db.Jobs
        join hold in db.Payments on job.Id equals hold.JobId
        where hold.Type == PaymentType.Hold
            && job.Status != JobStatus.Cancelled
            && !db.Payments.Any(p => p.JobId == job.Id && (p.Type == PaymentType.Release || p.Type == PaymentType.Refund))
        select new HeldJob { JobId = job.Id, ShipperId = job.ShipperId, DriverId = job.DriverId, Amount = hold.Amount };
}

internal sealed class AdminSummaryQuery(AppDbContext db) : IAdminSummaryQuery
{
    public async Task<AdminDayCounts> CountAsync(DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken)
    {
        // Bir başvuruya verilen karar, her belge için ayrı kayıt olarak aynı anda yazılır; başvuru başına bir sayılır.
        var applications = await db.DocumentReviews
            .Where(review => review.ReviewedAt >= windowStart && review.ReviewedAt < windowEnd)
            .Select(review => new { review.UserId, review.ReviewedAt })
            .Distinct()
            .CountAsync(cancellationToken);
        var disputes = await db.Disputes.CountAsync(dispute => dispute.DecidedAt >= windowStart && dispute.DecidedAt < windowEnd, cancellationToken);
        var held = Escrow.HeldJobs(db);
        var amount = await held.SumAsync(job => job.Amount, cancellationToken);
        var jobs = await held.CountAsync(cancellationToken);
        return new AdminDayCounts(applications, disputes, amount, jobs);
    }
}
