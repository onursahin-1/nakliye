using Nakliye.Domain.Common;
using Nakliye.Domain.Listings;

namespace Nakliye.UnitTests.Domain;

/// <summary>UC-04 alan kuralları: talep süresi, yeniden gönderme ve zaman çakışması.</summary>
public sealed class MatchingRuleTests
{
    private static JobRequest NewRequest(DateTimeOffset? notAfter = null) =>
        JobRequest.Create(Guid.NewGuid(), Guid.NewGuid(), JobRequestDirection.DriverRequest, TestData.Now, notAfter);

    [Fact]
    public void Request_EndsAtTheEarlierOf_TwoHours_OrTheGivenLimit()
    {
        Assert.Equal(TestData.Now.AddHours(2), NewRequest(TestData.Now.AddDays(1)).ExpiresAt);
        Assert.Equal(TestData.Now.AddMinutes(45), NewRequest(TestData.Now.AddMinutes(45)).ExpiresAt);
        Assert.Throws<DomainException>(() => NewRequest(TestData.Now));
    }

    [Fact]
    public void OpenAndOverdue_DependOnTheClock()
    {
        var request = NewRequest();

        Assert.True(request.IsOpen(TestData.Now.AddHours(2)));
        Assert.False(request.IsOverdue(TestData.Now.AddHours(2)));
        Assert.False(request.IsOpen(TestData.Now.AddHours(2).AddSeconds(1)));
        Assert.True(request.IsOverdue(TestData.Now.AddHours(2).AddSeconds(1)));
    }

    [Fact]
    public void WithdrawnOrExpiredRequest_CanBeReopened_ButRejectedCannot()
    {
        var withdrawn = NewRequest();
        withdrawn.Withdraw();
        var expired = NewRequest();
        expired.Expire(TestData.Now.AddHours(3));
        var rejected = NewRequest();
        rejected.Reject();

        withdrawn.Reopen(TestData.Now.AddHours(1));
        expired.Reopen(TestData.Now.AddHours(4));

        Assert.Equal(JobRequestStatus.Pending, withdrawn.Status);
        Assert.Equal(TestData.Now.AddHours(3), withdrawn.ExpiresAt);
        Assert.Equal(TestData.Now.AddHours(6), expired.ExpiresAt);
        Assert.Throws<DomainException>(() => rejected.Reopen(TestData.Now.AddHours(1)));
        Assert.Throws<DomainException>(() => withdrawn.Reopen(TestData.Now.AddHours(1)));
    }

    [Fact]
    public void Listings_Overlap_FromPickupStartToDeliveryEnd()
    {
        var draft = TestData.Draft();
        var first = Listing.Publish(Guid.NewGuid(), draft, TestData.Now);
        var sameDays = Listing.Publish(Guid.NewGuid(), draft, TestData.Now);
        var afterDelivery = Listing.Publish(Guid.NewGuid(), draft with
        {
            Pickup = draft.Pickup with { From = draft.Delivery.To, To = draft.Delivery.To.AddHours(3) },
            Delivery = draft.Delivery with { From = draft.Delivery.To.AddDays(1), To = draft.Delivery.To.AddDays(1).AddHours(4) },
        }, TestData.Now);

        Assert.True(first.OverlapsWith(sameDays));
        Assert.False(first.OverlapsWith(afterDelivery));
        Assert.False(afterDelivery.OverlapsWith(first));
    }
}
