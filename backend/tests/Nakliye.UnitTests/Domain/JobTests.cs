using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.UnitTests.Domain;

public sealed class JobTests
{
    private static readonly DateTimeOffset Now = new(2026, 11, 10, 9, 0, 0, TimeSpan.Zero);

    private static Job NewJob(decimal freight = 18_500m, decimal feeRate = 0.03m) =>
        Job.Match(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), freight, feeRate, Now);

    [Fact]
    public void Match_StartsInMatchedStatus_AndFixesPlatformFee()
    {
        var job = NewJob();

        Assert.Equal(JobStatus.Matched, job.Status);
        Assert.Equal(555m, job.PlatformFee);
        Assert.Equal(17_945m, job.DriverPayout);
        Assert.Equal(Now, job.StatusChangedAt);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-100)]
    public void Match_RejectsNonPositiveFreight(decimal freight)
    {
        Assert.Throws<DomainException>(() => NewJob(freight: freight));
    }

    [Theory]
    [InlineData(-0.01)]
    [InlineData(0.11)]
    public void Match_RejectsFeeRateOutsideAllowedRange(decimal feeRate)
    {
        Assert.Throws<DomainException>(() => NewJob(feeRate: feeRate));
    }

    [Fact]
    public void Match_RejectsSameUserAsDriverAndShipper()
    {
        var user = Guid.NewGuid();

        Assert.Throws<DomainException>(() => Job.Match(Guid.NewGuid(), user, user, 1_000m, 0.03m, Now));
    }

    [Fact]
    public void HappyPath_EndsCompleted()
    {
        var job = NewJob();

        job.MarkLoaded(Now.AddHours(1));
        job.StartTransit(Now.AddHours(2));
        job.MarkDelivered(Now.AddHours(7));
        job.ConfirmDelivery(Now.AddHours(8));

        Assert.Equal(JobStatus.Completed, job.Status);
        Assert.Equal(Now.AddHours(8), job.StatusChangedAt);
    }

    [Fact]
    public void Dispute_CanBeOpenedAfterDelivery_AndResolved()
    {
        var job = NewJob();
        job.MarkLoaded(Now);
        job.StartTransit(Now);
        job.MarkDelivered(Now);

        job.OpenDispute(Now);
        Assert.Equal(JobStatus.Disputed, job.Status);

        job.ResolveDispute(Now);
        Assert.Equal(JobStatus.Completed, job.Status);
    }

    [Fact]
    public void Delivery_CannotBeConfirmedBeforeItIsDelivered()
    {
        var job = NewJob();
        job.MarkLoaded(Now);

        var error = Assert.Throws<DomainException>(() => job.ConfirmDelivery(Now));
        Assert.Contains("Loaded", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Cancel_IsOnlyAllowedBeforeLoading()
    {
        var notLoaded = NewJob();
        notLoaded.Cancel(Now);
        Assert.Equal(JobStatus.Cancelled, notLoaded.Status);

        var loaded = NewJob();
        loaded.MarkLoaded(Now);
        Assert.Throws<DomainException>(() => loaded.Cancel(Now));
    }

    [Theory]
    [InlineData(JobStatus.Completed)]
    [InlineData(JobStatus.Cancelled)]
    public void FinalStatuses_AllowNoFurtherTransitions(JobStatus finalStatus)
    {
        var job = NewJob();
        if (finalStatus == JobStatus.Cancelled)
        {
            job.Cancel(Now);
        }
        else
        {
            job.MarkLoaded(Now);
            job.StartTransit(Now);
            job.MarkDelivered(Now);
            job.ConfirmDelivery(Now);
        }

        foreach (var next in Enum.GetValues<JobStatus>())
        {
            Assert.False(job.CanTransitionTo(next));
        }
    }

    /// <summary>
    /// H16: istemci saati Türkiye ofsetiyle (+03:00) gelebilir; Npgsql timestamptz'ye yalnızca UTC yazar. Varış,
    /// tahmini varış ve geçmiş kaydı aynı anı UTC olarak saklar.
    /// </summary>
    [Fact]
    public void ClientTimes_AreStoredAsUtc()
    {
        var job = NewJob();
        var turkey = TimeSpan.FromHours(3);
        var arrived = Now.AddMinutes(10).ToOffset(turkey);
        var eta = Now.AddHours(4).ToOffset(turkey);

        job.ArriveAtPickup(arrived);
        job.ReportDelay(eta, "Gümrük kuyruğu uzun.", Now);
        job.MarkLoaded(Now.AddHours(1));
        var loaded = JobStatusEvent.Record(job, Guid.NewGuid(), occurredAt: Now.AddMinutes(30).ToOffset(turkey));
        var remark = JobStatusEvent.Remark(job, Guid.NewGuid(), arrived, "Not");

        Assert.Equal(TimeSpan.Zero, job.ArrivedAtPickupAt!.Value.Offset);
        Assert.Equal(TimeSpan.Zero, job.EstimatedArrivalAt!.Value.Offset);
        Assert.Equal(TimeSpan.Zero, loaded.OccurredAt.Offset);
        Assert.Equal(TimeSpan.Zero, remark.OccurredAt.Offset);
        Assert.Equal(eta, job.EstimatedArrivalAt);
        Assert.Equal(Now.AddMinutes(30), loaded.OccurredAt);
    }
}
