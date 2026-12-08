using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;

namespace Nakliye.UnitTests.Domain;

public sealed class ListingTests
{
    [Fact]
    public void Publish_CreatesPublishedListing()
    {
        var listing = Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now);

        Assert.Equal(ListingStatus.Published, listing.Status);
        Assert.Equal(4326, listing.PickupPoint.SRID);
    }

    [Fact]
    public void Publish_RejectsDeliveryEndingBeforePickupStarts()
    {
        var draft = TestData.Draft();
        draft = draft with { Delivery = draft.Delivery with { From = TestData.Now.AddHours(1), To = TestData.Now.AddHours(2) } };

        Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));
    }

    [Fact]
    public void Publish_RejectsPickupInThePast()
    {
        var draft = TestData.Draft();
        draft = draft with { Pickup = draft.Pickup with { From = TestData.Now.AddHours(-5), To = TestData.Now.AddHours(-1) } };

        Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(40.01)]
    public void Publish_RejectsWeightOutsideTruckLimits(decimal weight)
    {
        var draft = TestData.Draft() with { WeightTons = weight };

        Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));
    }

    [Fact]
    public void MatchedListing_CannotBeCancelled()
    {
        var listing = Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now);
        listing.MarkMatched();

        Assert.Throws<DomainException>(listing.Cancel);
    }

    [Theory]
    [InlineData(91, 30)]
    [InlineData(40, 181)]
    public void Geo_RejectsInvalidCoordinates(double latitude, double longitude)
    {
        Assert.Throws<DomainException>(() => Geo.At(latitude, longitude));
    }
}

public sealed class JobRequestTests
{
    [Theory]
    [InlineData(JobRequestDirection.DriverRequest)]
    [InlineData(JobRequestDirection.ShipperOffer)]
    public void ResponseWindow_IsTwoHours(JobRequestDirection direction)
    {
        var request = JobRequest.Create(Guid.NewGuid(), Guid.NewGuid(), direction, TestData.Now);

        Assert.Equal(TestData.Now.AddHours(2), request.ExpiresAt);
    }

    [Fact]
    public void Accept_FailsAfterExpiry()
    {
        var request = JobRequest.Create(Guid.NewGuid(), Guid.NewGuid(), JobRequestDirection.DriverRequest, TestData.Now);

        Assert.Throws<DomainException>(() => request.Accept(TestData.Now.AddHours(3)));

        request.Expire(TestData.Now.AddHours(3));
        Assert.Equal(JobRequestStatus.Expired, request.Status);
    }

    [Fact]
    public void Expire_IsNotAllowedBeforeDeadline()
    {
        var request = JobRequest.Create(Guid.NewGuid(), Guid.NewGuid(), JobRequestDirection.ShipperOffer, TestData.Now);

        Assert.Throws<DomainException>(() => request.Expire(TestData.Now.AddHours(1)));
    }
}

public sealed class RatingTests
{
    private static readonly Guid Driver = Guid.NewGuid();
    private static readonly Guid Shipper = Guid.NewGuid();

    [Fact]
    public void DriverRatesShipper()
    {
        var rating = Rating.Give(TestData.CompletedJob(Driver, Shipper), Driver, new RatingScores(5, 4, 5, 5), "Ödeme hızlıydı.", TestData.Now);

        Assert.Equal(Shipper, rating.RateeId);
    }

    [Fact]
    public void OutsiderCannotRate()
    {
        Assert.Throws<DomainException>(() =>
            Rating.Give(TestData.CompletedJob(Driver, Shipper), Guid.NewGuid(), new RatingScores(5, 5, 5, 5), null, TestData.Now));
    }

    [Fact]
    public void UnfinishedJobCannotBeRated()
    {
        Assert.Throws<DomainException>(() =>
            Rating.Give(TestData.DeliveredJob(Driver, Shipper), Driver, new RatingScores(5, 5, 5, 5), null, TestData.Now));
    }

    [Fact]
    public void RatingWindow_ClosesAfterSevenDays()
    {
        var job = TestData.CompletedJob(Driver, Shipper);

        Rating.Give(job, Driver, new RatingScores(5, 5, 5, 5), null, TestData.Now.AddDays(7));
        Assert.Throws<DomainException>(() =>
            Rating.Give(job, Shipper, new RatingScores(5, 5, 5, 5), null, TestData.Now.AddDays(7).AddMinutes(1)));
    }

    [Theory]
    [InlineData(0, 5, 5, 5)]
    [InlineData(5, 6, 5, 5)]
    [InlineData(5, 5, 5, -1)]
    public void ScoresMustBeBetweenOneAndFive(int overall, int timeliness, int communication, int reliability)
    {
        Assert.Throws<DomainException>(() =>
            Rating.Give(TestData.CompletedJob(Driver, Shipper), Shipper, new RatingScores(overall, timeliness, communication, reliability), null, TestData.Now));
    }
}

public sealed class DisputeTests
{
    private static readonly Guid Driver = Guid.NewGuid();
    private static readonly Guid Shipper = Guid.NewGuid();

    [Fact]
    public void Open_MovesJobToDisputed()
    {
        var job = TestData.DeliveredJob(Driver, Shipper);

        var dispute = Dispute.Open(job, Shipper, DisputeReason.MissingOrDamaged, "3 palet hasarlı geldi.", TestData.Now);

        Assert.Equal(JobStatus.Disputed, job.Status);
        Assert.Equal(DisputeStatus.Open, dispute.Status);
    }

    [Fact]
    public void PartialPayment_RequiresDriverAmount()
    {
        var dispute = Dispute.Open(TestData.DeliveredJob(Driver, Shipper), Shipper, DisputeReason.Delay, "Gecikme", TestData.Now);

        Assert.Throws<DomainException>(() => dispute.Resolve(DisputeDecision.PartialPayment, null, Guid.NewGuid(), TestData.Now));

        dispute.Resolve(DisputeDecision.PartialPayment, 15_000m, Guid.NewGuid(), TestData.Now);
        Assert.Equal(15_000m, dispute.DriverAmount);
    }

    [Fact]
    public void OnlyOpenerCanWithdraw()
    {
        var dispute = Dispute.Open(TestData.DeliveredJob(Driver, Shipper), Driver, DisputeReason.PaymentDisagreement, "Ödeme", TestData.Now);

        Assert.Throws<DomainException>(() => dispute.Withdraw(Shipper, TestData.Now));
    }
}

public sealed class MessageTests
{
    [Fact]
    public void OnlyJobPartiesCanSend()
    {
        var job = TestData.DeliveredJob(Guid.NewGuid(), Guid.NewGuid());

        Assert.Throws<DomainException>(() => Message.Send(job, Guid.NewGuid(), "Merhaba", null, TestData.Now));
    }

    [Fact]
    public void Messaging_BecomesReadOnlyThirtyDaysAfterCompletion()
    {
        var job = TestData.CompletedJob(Guid.NewGuid(), Guid.NewGuid());

        Message.Send(job, job.DriverId, "Teşekkürler", null, TestData.Now.AddDays(30));
        Assert.Throws<DomainException>(() => Message.Send(job, job.DriverId, "Merhaba", null, TestData.Now.AddDays(31)));
    }

    [Fact]
    public void MarkRead_KeepsFirstReadTime()
    {
        var job = TestData.DeliveredJob(Guid.NewGuid(), Guid.NewGuid());
        var message = Message.Send(job, job.DriverId, "Rampadayım.", null, TestData.Now);

        message.MarkRead(TestData.Now.AddMinutes(1));
        message.MarkRead(TestData.Now.AddMinutes(5));

        Assert.Equal(TestData.Now.AddMinutes(1), message.ReadAt);
    }
}
