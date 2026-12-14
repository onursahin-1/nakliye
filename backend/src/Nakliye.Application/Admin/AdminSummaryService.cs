using Nakliye.Application.Abstractions;
using Nakliye.Domain.Common;

namespace Nakliye.Application.Admin;

/// <param name="Day">Türkiye saatine göre bugün.</param>
/// <param name="ApplicationDecisions">Bugün verilen başvuru kararları (UC-08).</param>
/// <param name="DisputeDecisions">Bugün verilen itiraz kararları (UC-14).</param>
/// <param name="TotalDecisions">İkisinin toplamı (kuyruktaki "Bugün karar").</param>
/// <param name="HeldInEscrow">Şu an emanette bekleyen navlun toplamı (TL).</param>
/// <param name="JobsInEscrow">Navlunu emanette bekleyen iş sayısı.</param>
public sealed record AdminSummary(
    DateOnly Day,
    int ApplicationDecisions,
    int DisputeDecisions,
    int TotalDecisions,
    decimal HeldInEscrow,
    int JobsInEscrow);

/// <summary>Yönetici panelinin özet sayıları. "Bugün", Türkiye saatiyle gece yarısından gece yarısına.</summary>
public sealed class AdminSummaryService(IAdminSummaryQuery query, IClock clock)
{
    public async Task<AdminSummary> TodayAsync(CancellationToken cancellationToken)
    {
        var local = clock.UtcNow.ToOffset(TurkeyTime.Offset);
        var day = DateOnly.FromDateTime(local.DateTime);
        var from = new DateTimeOffset(day.ToDateTime(TimeOnly.MinValue), TurkeyTime.Offset).ToUniversalTime();
        var counts = await query.CountAsync(from, from.AddDays(1), cancellationToken);
        return new AdminSummary(
            day,
            counts.ApplicationDecisions,
            counts.DisputeDecisions,
            counts.ApplicationDecisions + counts.DisputeDecisions,
            counts.HeldInEscrow,
            counts.JobsInEscrow);
    }
}
