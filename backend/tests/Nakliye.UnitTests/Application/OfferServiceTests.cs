using Nakliye.Application.Common;
using Nakliye.Application.Matching;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-10: uygun şoförler, teklif, kabul (4a), ret ve süre (6a); FR-08, FR-10.</summary>
public sealed class OfferServiceTests
{
    private static Task<CandidateView> OfferAsync(MatchingTestContext context, Listing listing, User driver) =>
        context.Offers.SendOfferAsync(context.Shipper.Id, listing.Id, driver.Id, CancellationToken.None);

    [Fact]
    public async Task Candidates_AreActiveFittingAndFreeDrivers_SortedByRating()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var rated = context.AddDriver("+905321110001", "Hasan Yıldız");
        var pending = context.AddDriver("+905321110002", "Onaysız Şoför", active: false);
        var reefer = context.AddDriver("+905321110003", "Soğuk Zincir", withPreferences: false);
        context.Vehicles.Add(Vehicle.Register(reefer.Id, "34 SZ 001", TrailerType.Reefer, 24m));
        var job = TestData.CompletedJob(rated.Id, Guid.NewGuid());
        context.Ratings.Add(Rating.Give(job, job.ShipperId, new RatingScores(5, 5, 5, 5), null, TestData.Now));

        var list = await context.Offers.ListCandidatesAsync(context.Shipper.Id, listing.Id, CancellationToken.None);

        Assert.Equal([rated.Id, context.Driver.Id], list.Select(c => c.DriverId));
        Assert.Equal(5.0, list[0].Rating);
        Assert.Equal(TrailerType.Curtainsider, list[0].Trailer);
        Assert.DoesNotContain(list, c => c.DriverId == pending.Id || c.DriverId == reefer.Id);
        Assert.All(list, c => Assert.Null(c.RequestStatus));
    }

    [Fact]
    public async Task BusyDriver_IsNotACandidate_AndCannotGetAnOffer()
    {
        var context = new MatchingTestContext();
        var first = context.Publish();
        var request = await context.RequestAsync(first);
        await context.ApproveAsync(first, request.Id);
        var sameDay = context.Publish();

        var list = await context.Offers.ListCandidatesAsync(context.Shipper.Id, sameDay.Id, CancellationToken.None);
        var error = await Assert.ThrowsAsync<AppException>(() => OfferAsync(context, sameDay, context.Driver));

        Assert.DoesNotContain(list, c => c.DriverId == context.Driver.Id);
        Assert.Equal(AppErrorCode.Conflict, error.Code);
    }

    /// <summary>Adım 6 ve 4a: ilk kabul eden eşleşir, diğer şoförlere giden teklifler geri çekilir.</summary>
    [Fact]
    public async Task FirstDriverToAccept_GetsTheJob_AndOtherOffersAreWithdrawn()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var other = context.AddDriver("+905321110001", "Hasan Yıldız");
        var mine = await OfferAsync(context, listing, context.Driver);
        var theirs = await OfferAsync(context, listing, other);

        var job = await context.Matches.AcceptOfferAsync(context.Driver.Id, mine.RequestId!.Value, CancellationToken.None);
        var late = await Assert.ThrowsAsync<AppException>(() => context.Matches.AcceptOfferAsync(other.Id, theirs.RequestId!.Value, CancellationToken.None));

        Assert.Equal(JobStatus.Matched, job.Status);
        Assert.Equal(context.Driver.Id, job.Driver.Id);
        Assert.Equal(ListingStatus.Matched, listing.Status);
        Assert.Equal(JobRequestStatus.Accepted, context.RequestOf(mine.RequestId!.Value).Status);
        Assert.Equal(JobRequestStatus.Withdrawn, context.RequestOf(theirs.RequestId!.Value).Status);
        Assert.Equal(AppErrorCode.Conflict, late.Code);
        Assert.Single(context.Payments.Holds);
        Assert.Equal("driver", job.Events[0].Actor);
    }

    /// <summary>
    /// H28: kabul sunucuda tamamlanır ama yanıt bağlantı koptuğu için telefona ulaşmaz; şoför yeniden basar (teklif süresi
    /// o arada dolmuş olsa bile). İkinci kabul aynı işi döndürür; ikinci iş, ikinci emanet ya da 409 yok. Başka şoför aynı
    /// teklif kimliğiyle işi alamaz.
    /// </summary>
    [Fact]
    public async Task AcceptingTheSameOfferAgain_AfterALostResponse_ReturnsTheSameJob_AndMovesNoMoney()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var other = context.AddDriver("+905321110002", "Ali Kaya");
        var offer = await OfferAsync(context, listing, context.Driver);
        var first = await context.Matches.AcceptOfferAsync(context.Driver.Id, offer.RequestId!.Value, CancellationToken.None);
        context.Clock.Advance(TimeSpan.FromHours(3));

        var again = await context.Matches.AcceptOfferAsync(context.Driver.Id, offer.RequestId!.Value, CancellationToken.None);
        var stranger = await Assert.ThrowsAsync<AppException>(() => context.Matches.AcceptOfferAsync(other.Id, offer.RequestId!.Value, CancellationToken.None));

        Assert.Equal(first.Id, again.Id);
        Assert.Single(context.Payments.Holds);
        Assert.Equal(JobRequestStatus.Accepted, context.RequestOf(offer.RequestId!.Value).Status);
        Assert.Equal(AppErrorCode.NotFound, stranger.Code);
    }

    [Fact]
    public async Task Offer_IsSeenByTheDriverAndTheShipper_AsAnOffer()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();

        var sent = await OfferAsync(context, listing, context.Driver);
        var driverSide = Assert.Single(await context.Requests.ListMineAsync(context.Driver.Id, CancellationToken.None));
        var shipperSide = Assert.Single(await context.Matches.ListForListingAsync(context.Shipper.Id, listing.Id, CancellationToken.None));

        Assert.Equal(JobRequestStatus.Pending, sent.RequestStatus);
        Assert.Equal(JobRequestDirection.ShipperOffer, sent.RequestDirection);
        Assert.Equal(JobRequestDirection.ShipperOffer, driverSide.Direction);
        Assert.Equal(JobRequestDirection.ShipperOffer, shipperSide.Direction);
        Assert.Equal(TestData.Now.AddHours(2), driverSide.ExpiresAt);
    }

    /// <summary>6a: şoför reddeder; işveren isterse yeniden teklif gönderebilir.</summary>
    [Fact]
    public async Task DeclinedOffer_CanBeSentAgain()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var sent = await OfferAsync(context, listing, context.Driver);

        await context.Matches.DeclineOfferAsync(context.Driver.Id, sent.RequestId!.Value, CancellationToken.None);
        var declined = context.RequestOf(sent.RequestId!.Value).Status;
        var again = await OfferAsync(context, listing, context.Driver);

        Assert.Equal(JobRequestStatus.Rejected, declined);
        Assert.Equal(JobRequestStatus.Pending, again.RequestStatus);
        Assert.Equal(sent.RequestId, again.RequestId);
    }

    /// <summary>6a ve sınır değer: teklif 2 saat geçerli; 2 saat + 1 dk'da kabul edilemez ve düşer.</summary>
    [Fact]
    public async Task Offer_ExpiresAfterTwoHours()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var sent = await OfferAsync(context, listing, context.Driver);

        context.Clock.Advance(TimeSpan.FromHours(2) + TimeSpan.FromMinutes(1));
        var error = await Assert.ThrowsAsync<AppException>(() => context.Matches.AcceptOfferAsync(context.Driver.Id, sent.RequestId!.Value, CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal(JobRequestStatus.Expired, context.RequestOf(sent.RequestId!.Value).Status);
        Assert.Equal(ListingStatus.Published, listing.Status);
    }

    [Fact]
    public async Task OnlyTheOfferedDriverAccepts_AndTheShipperCannotApproveAnOffer()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var stranger = context.AddDriver("+905321110001", "Ali Kaya");
        var sent = await OfferAsync(context, listing, context.Driver);

        var byStranger = await Assert.ThrowsAsync<AppException>(() => context.Matches.AcceptOfferAsync(stranger.Id, sent.RequestId!.Value, CancellationToken.None));
        var byShipper = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, sent.RequestId!.Value));

        Assert.Equal(AppErrorCode.NotFound, byStranger.Code);
        Assert.Equal(AppErrorCode.Conflict, byShipper.Code);
        Assert.Equal(JobRequestStatus.Pending, context.RequestOf(sent.RequestId!.Value).Status);
    }

    [Fact]
    public async Task DriverWhoAlreadyRequested_IsApproved_NotOffered()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        await context.RequestAsync(listing);

        var error = await Assert.ThrowsAsync<AppException>(() => OfferAsync(context, listing, context.Driver));
        var list = await context.Offers.ListCandidatesAsync(context.Shipper.Id, listing.Id, CancellationToken.None);

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal(JobRequestDirection.DriverRequest, Assert.Single(list).RequestDirection);
    }

    /// <summary>R2: başka işverenin ilanı için şoför listesi ve teklif 404.</summary>
    [Fact]
    public async Task AnotherShipper_CannotSeeCandidatesOrOffer()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var other = context.AddShipper("+905329990000", "Başka Lojistik");

        var list = await Assert.ThrowsAsync<AppException>(() => context.Offers.ListCandidatesAsync(other.Id, listing.Id, CancellationToken.None));
        var offer = await Assert.ThrowsAsync<AppException>(() => context.Offers.SendOfferAsync(other.Id, listing.Id, context.Driver.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, list.Code);
        Assert.Equal(AppErrorCode.NotFound, offer.Code);
    }
}
