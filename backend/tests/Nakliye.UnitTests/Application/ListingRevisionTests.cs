using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Domain.Common;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-09: işveren yayındaki ilanı düzenler ya da gerekçesiyle iptal eder (FR-17).</summary>
public sealed class ListingRevisionTests
{
    private static async Task<(ListingTestContext Context, Guid ListingId)> PublishedAsync()
    {
        var ctx = new ListingTestContext();
        var result = await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(), CancellationToken.None);
        return (ctx, result.Listing.Id);
    }

    /// <summary>Yayınlanan ilanın tarih ve yük bilgisiyle düzenleme girdisi.</summary>
    private static ReviseListingInput Revise(decimal freight = 18_500m, decimal weight = 18m, int shiftHours = 0)
    {
        var input = ListingTestContext.Input();
        var shift = TimeSpan.FromHours(shiftHours);
        return new ReviseListingInput(
            input.Pickup.From + shift,
            input.Pickup.To + shift,
            input.Delivery.From + shift,
            input.Delivery.To + shift,
            input.Cargo with { WeightTons = weight },
            freight);
    }

    private static JobRequest Request(ListingTestContext ctx, Guid listingId, Action<JobRequest>? change = null)
    {
        var listing = ctx.Listings.Items.Single(l => l.Id == listingId);
        var request = JobRequest.Create(listingId, Guid.NewGuid(), JobRequestDirection.DriverRequest, ctx.Clock.UtcNow, listing.PickupTo);
        change?.Invoke(request);
        ctx.Requests.Add(request);
        return request;
    }

    [Fact]
    public async Task Update_ChangesTheListing_AndAsksPendingDriversToConfirmAgain()
    {
        var (ctx, id) = await PublishedAsync();
        var pending = Request(ctx, id);
        var withdrawn = Request(ctx, id, r => r.Withdraw());
        ctx.Clock.Advance(TimeSpan.FromMinutes(30));

        var result = await ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(freight: 21_000m, shiftHours: 2), CancellationToken.None);

        Assert.Equal(21_000m, result.Listing.Freight);
        Assert.Equal(20_370m, result.Listing.DriverPayout);
        Assert.Equal(ctx.Clock.UtcNow, result.Listing.RevisedAt);
        Assert.Equal(ListingStatus.Published, result.Listing.Status);
        Assert.Equal(JobRequestStatus.Superseded, pending.Status);
        Assert.Equal(JobRequestStatus.Withdrawn, withdrawn.Status);
        Assert.Single(ctx.Listings.Items);
    }

    /// <summary>Yeniden onay: ilan değişince kapanan talep, şoför yeniden gönderdiğinde tekrar açılır.</summary>
    [Fact]
    public void SupersededRequest_CanBeSentAgain()
    {
        var request = JobRequest.Create(Guid.NewGuid(), Guid.NewGuid(), JobRequestDirection.DriverRequest, TestData.Now, TestData.Now.AddDays(1));
        request.Supersede();

        request.Reopen(TestData.Now.AddMinutes(5), TestData.Now.AddDays(1));

        Assert.Equal(JobRequestStatus.Pending, request.Status);
    }

    /// <summary>UC-09 adım 4: UC-02 kuralları geçerli (40 t sınırı, geçmiş tarih); hatada ilan değişmez.</summary>
    [Fact]
    public async Task Update_UsesTheSameRulesAsPublishing()
    {
        var (ctx, id) = await PublishedAsync();

        await Assert.ThrowsAsync<DomainException>(() => ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(weight: 45m), CancellationToken.None));
        await Assert.ThrowsAsync<DomainException>(() => ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(shiftHours: -72), CancellationToken.None));

        var listing = ctx.Listings.Items.Single();
        Assert.Equal(18m, listing.WeightTons);
        Assert.Null(listing.RevisedAt);
    }

    /// <summary>Yer değişmez: düzenlemede mesafe yeniden hesaplanmaz, adres korunur.</summary>
    [Fact]
    public async Task Update_KeepsThePlacesAndDistance()
    {
        var (ctx, id) = await PublishedAsync();
        var before = ctx.Listings.Items.Single();
        var (address, distance, calls) = (before.PickupAddress, before.DistanceKm, ctx.Routes.Calls.Count);

        var result = await ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(weight: 20m, shiftHours: 4), CancellationToken.None);

        Assert.Equal(address, result.Listing.Pickup.Address);
        Assert.Equal(distance, result.Listing.DistanceKm);
        Assert.Equal(20m, result.Listing.WeightTons);
        Assert.Equal(calls, ctx.Routes.Calls.Count);
    }

    [Fact]
    public async Task Cancel_RemovesTheListing_WithAReason_AndClosesPendingRequests()
    {
        var (ctx, id) = await PublishedAsync();
        var pending = Request(ctx, id);

        var view = await ctx.Service.CancelAsync(ctx.User.Id, id, "  Müşteri siparişi iptal etti.  ", CancellationToken.None);

        Assert.Equal(ListingStatus.Cancelled, view.Status);
        Assert.Equal("Müşteri siparişi iptal etti.", view.CancelReason);
        Assert.Equal(JobRequestStatus.ListingCancelled, pending.Status);
    }

    /// <summary>Sınır değer: gerekçe 5 karakterden kısa ya da 300'den uzun olamaz.</summary>
    [Theory]
    [InlineData("")]
    [InlineData("Yok")]
    [InlineData("1234")]
    public async Task Cancel_NeedsAReasonOfAtLeastFiveCharacters(string reason)
    {
        var (ctx, id) = await PublishedAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CancelAsync(ctx.User.Id, id, reason, CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Equal(ListingStatus.Published, ctx.Listings.Items.Single().Status);
    }

    [Fact]
    public async Task Cancel_ReasonLimit_Is300Characters()
    {
        var (ctx, id) = await PublishedAsync();

        var tooLong = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CancelAsync(ctx.User.Id, id, new string('a', 301), CancellationToken.None));
        var view = await ctx.Service.CancelAsync(ctx.User.Id, id, new string('a', 300), CancellationToken.None);

        Assert.Equal(AppErrorCode.Validation, tooLong.Code);
        Assert.Equal(ListingStatus.Cancelled, view.Status);
    }

    /// <summary>1a: eşleşmiş ilan düzenlenemez ve iptal edilemez.</summary>
    [Fact]
    public async Task MatchedListing_CannotBeChangedOrCancelled()
    {
        var (ctx, id) = await PublishedAsync();
        ctx.Listings.Items.Single().MarkMatched();

        var update = await Assert.ThrowsAsync<AppException>(() => ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(), CancellationToken.None));
        var cancel = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CancelAsync(ctx.User.Id, id, "Vazgeçtik artık.", CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, update.Code);
        Assert.Equal(AppErrorCode.Conflict, cancel.Code);
        Assert.Equal(ListingStatus.Matched, ctx.Listings.Items.Single().Status);
    }

    /// <summary>R2: başka işverenin ilanı görünmez; düzenleme ve iptal 404 döner.</summary>
    [Fact]
    public async Task AnotherShippersListing_IsNotFound()
    {
        var (ctx, id) = await PublishedAsync();
        var other = User.Register("+905329990000", UserRole.Shipper, TestData.Now);
        other.Activate();
        ctx.Users.Add(other);

        var update = await Assert.ThrowsAsync<AppException>(() => ctx.Service.UpdateAsync(other.Id, id, Revise(), CancellationToken.None));
        var cancel = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CancelAsync(other.Id, id, "Başkasının ilanı.", CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, update.Code);
        Assert.Equal(AppErrorCode.NotFound, cancel.Code);
    }

    [Fact]
    public async Task OverdueRequest_IsExpired_NotSuperseded()
    {
        var (ctx, id) = await PublishedAsync();
        var request = Request(ctx, id);
        ctx.Clock.Advance(TimeSpan.FromHours(3));

        await ctx.Service.UpdateAsync(ctx.User.Id, id, Revise(freight: 19_000m), CancellationToken.None);

        Assert.Equal(JobRequestStatus.Expired, request.Status);
    }
}
