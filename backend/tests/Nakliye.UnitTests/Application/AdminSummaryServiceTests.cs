using Nakliye.Application.Abstractions;
using Nakliye.Application.Admin;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeAdminSummaryQuery : IAdminSummaryQuery
{
    public AdminDayCounts Counts { get; set; } = new(0, 0, 0m, 0);

    public (DateTimeOffset From, DateTimeOffset To)? LastRange { get; private set; }

    public Task<AdminDayCounts> CountAsync(DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken)
    {
        LastRange = (windowStart, windowEnd);
        return Task.FromResult(Counts);
    }
}

/// <summary>Panel özeti: "bugün" Türkiye saatiyle (UTC+3) hesaplanır.</summary>
public sealed class AdminSummaryServiceTests
{
    [Fact]
    public async Task Today_IsTheTurkishCalendarDay_AndTotalsBothKindsOfDecision()
    {
        // UTC 14 Aralık 22:30 = Türkiye 15 Aralık 01:30: gece yarısından sonra "bugün" 15 Aralık olmalı.
        var clock = new FakeClock { UtcNow = new DateTimeOffset(2026, 12, 14, 22, 30, 0, TimeSpan.Zero) };
        var query = new FakeAdminSummaryQuery { Counts = new AdminDayCounts(3, 2, 37_000m, 2) };
        var service = new AdminSummaryService(query, clock);

        var summary = await service.TodayAsync(CancellationToken.None);

        Assert.Equal(new DateOnly(2026, 12, 15), summary.Day);
        Assert.Equal(new DateTimeOffset(2026, 12, 14, 21, 0, 0, TimeSpan.Zero), query.LastRange!.Value.From);
        Assert.Equal(new DateTimeOffset(2026, 12, 15, 21, 0, 0, TimeSpan.Zero), query.LastRange!.Value.To);
        Assert.Equal(TimeSpan.Zero, query.LastRange!.Value.From.Offset);
        Assert.Equal(5, summary.TotalDecisions);
        Assert.Equal(37_000m, summary.HeldInEscrow);
        Assert.Equal(2, summary.JobsInEscrow);
    }
}
