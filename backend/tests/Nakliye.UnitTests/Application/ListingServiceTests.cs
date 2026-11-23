using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Application.Matching;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeListingRepository : IListingRepository
{
    public List<Listing> Items { get; } = [];

    public void Add(Listing listing) => Items.Add(listing);

    public Task<IReadOnlyList<Listing>> ListByShipperAsync(Guid shipperId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Listing>>(Items.Where(l => l.ShipperId == shipperId).OrderByDescending(l => l.CreatedAt).ToList());

    public Task<Listing?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(l => l.Id == id));

    public Task<IReadOnlyList<Listing>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Listing>>(Items.Where(l => ids.Contains(l.Id)).ToList());
}

internal sealed class FakePlaceDirectory : IPlaceDirectory
{
    public static readonly District Nilufer = new(1612, "Nilüfer", 16, "Bursa", 40.2156, 28.9408, Region.Marmara);
    public static readonly District Sincan = new(622, "Sincan", 6, "Ankara", 39.9659, 32.5627, Region.CentralAnatolia);

    public IReadOnlyList<Province> Provinces { get; } =
    [
        new Province(6, "Ankara", [Sincan]),
        new Province(16, "Bursa", [Nilufer]),
    ];

    public District? FindDistrict(int districtId) => Provinces.SelectMany(p => p.Districts).FirstOrDefault(d => d.Id == districtId);
}

/// <summary>Her ölçümde aynı mesafeyi döner; gelen noktaları kaydeder.</summary>
internal sealed class FakeRouteDistance(decimal roadKm = 383m) : IRouteDistance
{
    public List<(Point From, Point To)> Calls { get; } = [];

    public Task<RouteDistance> MeasureAsync(Point origin, Point destination, CancellationToken cancellationToken)
    {
        Calls.Add((origin, destination));
        return Task.FromResult(new RouteDistance(decimal.Round(roadKm / 1.25m, 1), roadKm, "test"));
    }
}

internal sealed class ListingTestContext
{
    public static readonly PricingSettings Pricing = new(
        Enum.GetValues<TrailerType>().ToDictionary(t => t, _ => 45m), 0.15m, 0.15m, 3000m, 0.03m);

    public ListingTestContext(UserRole role = UserRole.Shipper, bool active = true)
    {
        User = User.Register("+905321234567", role, TestData.Now);
        if (active)
        {
            User.Activate();
        }

        Users.Add(User);
        Jobs = new FakeJobRepository(Listings);
        Service = new ListingService(
            Users,
            Listings,
            Requests,
            new FakePlaceDirectory(),
            Routes,
            Pricing,
            new FittingDrivers(Users, Vehicles, Documents, Jobs),
            new Notifier(Notifications, Clock),
            UnitOfWork,
            Clock);
    }

    public User User { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeListingRepository Listings { get; } = new();

    public FakeJobRequestRepository Requests { get; } = new();

    public FakeRouteDistance Routes { get; } = new();

    public FakeVehicleRepository Vehicles { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeJobRepository Jobs { get; }

    public FakeNotificationRepository Notifications { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public ListingService Service { get; }

    public static CreateListingInput Input(decimal freight = 18_500m, PinInput? pickupPin = null)
    {
        var pickupFrom = TestData.Now.AddDays(1);
        return new CreateListingInput(
            new StopInput(FakePlaceDirectory.Nilufer.Id, "Nilüfer OSB, Kayapa Cd. 12", pickupPin, pickupFrom, pickupFrom.AddHours(4)),
            new StopInput(FakePlaceDirectory.Sincan.Id, "Sincan 1. OSB, Ahi Evran Cd. 5", null, pickupFrom.AddDays(1), pickupFrom.AddDays(1).AddHours(8)),
            new CargoInput(CargoType.DryFood, 18m, 33, TrailerType.Curtainsider, null),
            freight);
    }
}

/// <summary>UC-02: ilan oluşturma (test planı TC-16).</summary>
public sealed class ListingServiceTests
{
    [Fact]
    public async Task ActiveShipper_PublishesListing_WithServerSideDistanceAndPlaces()
    {
        var ctx = new ListingTestContext();

        var result = await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(), CancellationToken.None);

        var listing = Assert.Single(ctx.Listings.Items);
        Assert.Equal(ListingStatus.Published, listing.Status);
        Assert.Equal(383m, listing.DistanceKm);
        Assert.Equal("Bursa", listing.PickupProvince);
        Assert.Equal(Region.CentralAnatolia, listing.DeliveryRegion);
        Assert.Equal(1, ctx.UnitOfWork.SaveCount);
        Assert.False(result.BelowSuggested);
        Assert.Equal(555m, result.Listing.PlatformFee);
        Assert.Equal(17_945m, result.Listing.DriverPayout);
        Assert.Equal(40.2156, result.Listing.Pickup.Latitude, 4);
    }

    [Fact]
    public async Task FreightBelowSuggestedRange_IsPublished_ButFlagged()
    {
        var ctx = new ListingTestContext();

        var result = await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(freight: 12_000m), CancellationToken.None);

        Assert.True(result.BelowSuggested);
        Assert.Single(ctx.Listings.Items);
    }

    [Fact]
    public async Task PendingShipper_CannotPublish()
    {
        var ctx = new ListingTestContext(active: false);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Empty(ctx.Listings.Items);
    }

    [Fact]
    public async Task Driver_CannotCreateListings()
    {
        var ctx = new ListingTestContext(UserRole.Driver);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
    }

    [Fact]
    public async Task UnknownDistrict_IsRejected()
    {
        var ctx = new ListingTestContext();
        var input = ListingTestContext.Input();
        input = input with { Pickup = input.Pickup with { DistrictId = 9999 } };

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.CreateAsync(ctx.User.Id, input, CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
    }

    [Fact]
    public async Task PinNearDistrictCenter_IsUsedAsTheLocation()
    {
        var ctx = new ListingTestContext();

        await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(pickupPin: new PinInput(40.24, 28.97)), CancellationToken.None);

        var listing = Assert.Single(ctx.Listings.Items);
        Assert.Equal(40.24, listing.PickupPoint.Y, 6);
        Assert.Equal(40.24, ctx.Routes.Calls[0].From.Y, 6);
    }

    [Fact]
    public async Task PinFarFromDistrict_IsRejected()
    {
        var ctx = new ListingTestContext();

        // İzmir civarı: Nilüfer merkezine ~230 km.
        var ex = await Assert.ThrowsAsync<AppException>(() =>
            ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(pickupPin: new PinInput(38.42, 27.14)), CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
        Assert.Contains("Nilüfer merkezine", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task DomainRules_StillApply()
    {
        var ctx = new ListingTestContext();
        var input = ListingTestContext.Input();
        input = input with { Cargo = input.Cargo with { WeightTons = 45m } };

        await Assert.ThrowsAsync<DomainException>(() => ctx.Service.CreateAsync(ctx.User.Id, input, CancellationToken.None));
    }

    [Fact]
    public async Task Quote_GivesDistance_Range_FeeAndBelowFlag()
    {
        var ctx = new ListingTestContext(active: false);
        var input = new QuoteInput(FakePlaceDirectory.Nilufer.Id, null, FakePlaceDirectory.Sincan.Id, null, TrailerType.Curtainsider, false, 12_000m);

        var quote = await ctx.Service.QuoteAsync(ctx.User.Id, input, CancellationToken.None);

        Assert.Equal(383m, quote.RoadKm);
        Assert.Equal(6, quote.MinTransitHours);
        Assert.Equal(new PriceView(14_650m, 19_820m, 45m), quote.Price);
        Assert.Equal(360m, quote.Split!.PlatformFee);
        Assert.True(quote.BelowSuggested);
    }

    [Fact]
    public async Task Quote_WithoutTrailerOrFreight_GivesOnlyDistance()
    {
        var ctx = new ListingTestContext();

        var quote = await ctx.Service.QuoteAsync(
            ctx.User.Id, new QuoteInput(FakePlaceDirectory.Nilufer.Id, null, FakePlaceDirectory.Sincan.Id, null, null, false, null), CancellationToken.None);

        Assert.Null(quote.Price);
        Assert.Null(quote.Split);
        Assert.False(quote.BelowSuggested);
        Assert.Equal(0.03m, quote.PlatformFeeRate);
    }

    [Fact]
    public async Task ListMine_ReturnsOwnListingsNewestFirst()
    {
        var ctx = new ListingTestContext();
        await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(freight: 18_000m), CancellationToken.None);
        ctx.Clock.Advance(TimeSpan.FromMinutes(5));
        await ctx.Service.CreateAsync(ctx.User.Id, ListingTestContext.Input(freight: 19_000m), CancellationToken.None);
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now));

        var mine = await ctx.Service.ListMineAsync(ctx.User.Id, CancellationToken.None);

        Assert.Equal([19_000m, 18_000m], mine.Select(l => l.Freight));
    }

    [Fact]
    public void Provinces_ComeFromTheDirectory()
    {
        var ctx = new ListingTestContext();

        Assert.Equal(["Ankara", "Bursa"], ctx.Service.Provinces.Select(p => p.Name));
    }
}
