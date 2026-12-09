using Nakliye.Application.Abstractions;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-13 / FR-16: anlık olay sinyali değer olarak karşılaştırılır, aynı sinyal bir kez gider (TC-75).</summary>
public sealed class RealtimeEventTests
{
    private static readonly Guid User = Guid.Parse("8d1f2c3a-0000-4000-8000-000000000001");
    private static readonly Guid Job = Guid.Parse("8d1f2c3a-0000-4000-8000-000000000002");

    [Fact]
    public void Same_user_kind_and_job_are_one_signal()
    {
        RealtimeEvent[] events =
        [
            new(User, RealtimeEventKind.Message, Job),
            new(User, RealtimeEventKind.Message, Job),
            new(User, RealtimeEventKind.Notification, null),
        ];

        var distinct = events.Distinct().ToList();

        Assert.Equal(2, distinct.Count);
        Assert.Equal(new RealtimeEvent(User, RealtimeEventKind.Message, Job), distinct[0]);
        Assert.Equal(User, distinct[1].UserId);
        Assert.Equal(RealtimeEventKind.Notification, distinct[1].Kind);
        Assert.Null(distinct[1].JobId);
    }

    [Fact]
    public void Different_job_is_a_different_signal()
    {
        var first = new RealtimeEvent(User, RealtimeEventKind.Message, Job);
        var second = first with { JobId = Guid.NewGuid() };

        Assert.NotEqual(first, second);
    }
}
