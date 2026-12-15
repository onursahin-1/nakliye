using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Market;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>Veritabanı yerine bellekte: kuş uçuşu mesafe ve aynı filtreler.</summary>
internal sealed class FakeMarketQuery(FakeListingRepository listings) : IMarketQuery
{
    public List<MarketCriteria> Calls { get; } = [];

    public Task<IReadOnlyList<MarketHit>> SearchAsync(MarketCriteria criteria, CancellationToken cancellationToken)
    {
        Calls.Add(criteria);
        var hits = listings.Items
            .Where(l => l.Status == ListingStatus.Published && l.PickupTo > criteria.Now && l.PickupTo >= criteria.From && l.PickupFrom <= criteria.Until)
            .Select(l => new MarketHit(l, Geo.StraightKm(criteria.Origin, l.PickupPoint)))
            .Where(hit => hit.DistanceToPickupKm <= criteria.RadiusKm)
            .Where(hit => criteria.DestinationProvince is null || hit.Listing.DeliveryProvince == criteria.DestinationProvince)
            .Where(hit => criteria.Destination is null || Geo.StraightKm(criteria.Destination, hit.Listing.DeliveryPoint) <= criteria.DestinationRadiusKm)
            .OrderBy(hit => hit.DistanceToPickupKm)
            .Take(criteria.Limit)
            .ToList();
        return Task.FromResult<IReadOnlyList<MarketHit>>(hits);
    }

    /// <summary>Okunan sayfa sayısı (önizlemenin bütün ilanları sayfa sayfa taradığını doğrulamak için).</summary>
    public int OpenPagesRead { get; private set; }

    public Task<IReadOnlyList<Listing>> ListOpenAsync(DateTimeOffset now, int skip, int take, CancellationToken cancellationToken)
    {
        OpenPagesRead++;
        return Task.FromResult<IReadOnlyList<Listing>>(listings.Items
            .Where(l => l.Status == ListingStatus.Published && l.PickupTo > now)
            .OrderBy(l => l.PickupFrom)
            .Skip(skip)
            .Take(take)
            .ToList());
    }
}

internal sealed class MarketTestContext
{
    public MarketTestContext(UserRole role = UserRole.Driver, bool active = true)
    {
        Driver = User.Register("+905321112233", role, TestData.Now);
        if (active)
        {
            Driver.Activate();
        }

        Users.Add(Driver);
        Market = new FakeMarketQuery(Listings);
        Jobs = new FakeJobRepository(Listings);
        Service = new MarketService(Users, Vehicles, Documents, Companies, Listings, Market, Ratings, Jobs, ListingTestContext.Pricing, Clock);
    }

    public User Driver { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeVehicleRepository Vehicles { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeListingRepository Listings { get; } = new();

    public FakeMarketQuery Market { get; }

    public FakeRatingRepository Ratings { get; } = new();

    public FakeJobRepository Jobs { get; }

    public MarketService Service { get; }

    /// <summary>Tenteli dorse, 26 t; kuru gıda ve paletli yük; Marmara ve İç Anadolu; en fazla 1.000 km.</summary>
    public void SavePreferences(TrailerType trailer = TrailerType.Curtainsider)
    {
        Vehicles.Add(Vehicle.Register(Driver.Id, "16 MK 482", trailer, 26m));
        var profile = DriverProfile.CreateFor(Driver.Id);
        profile.UpdatePreferences(trailer, [], TrailerCompatibility.CargoFor(trailer), [Region.Marmara, Region.CentralAnatolia], 1000);
        Users.AddDriverProfile(profile);
    }

    /// <param name="shipper">Verilmezse aktif bir işveren hesabı açılır (askıdaki işverenin ilanı şoföre gösterilmez).</param>
    public Listing Publish(Func<ListingDraft, ListingDraft>? change = null, string company = "Kuzey Lojistik Ltd. Şti.", Guid? shipper = null)
    {
        var shipperId = shipper ?? AddShipper().Id;
        Companies.Add(Company.Create(shipperId, company, "1234567890"));
        var listing = Listing.Publish(shipperId, (change ?? (d => d))(TestData.Draft()), TestData.Now);
        Listings.Add(listing);
        return listing;
    }

    public User AddShipper(bool active = true)
    {
        var shipper = User.Register($"+90533{Users.Items.Count:0000000}", UserRole.Shipper, TestData.Now);
        if (active)
        {
            shipper.Activate();
        }

        Users.Add(shipper);
        return shipper;
    }

    /// <summary>Nilüfer'den 50 km, önümüzdeki 7 gün.</summary>
    public static MarketSearchInput Search(bool matchOnly = true, MarketSort sort = MarketSort.Nearest, string? province = null, double? destLat = null, double? destLng = null) =>
        new(40.2, 28.95, 50, destLat, destLng, destLat is null ? null : 50, province, TestData.Now, TestData.Now.AddDays(7), matchOnly, sort);
}

public sealed class MarketServiceTests
{
    private static ListingStop Shift(ListingStop stop, double latitude, double longitude, string province, string district, Region region) =>
        stop with { Point = Geo.At(latitude, longitude), Province = province, District = district, Region = region };

    [Fact]
    public async Task Search_FindsNearbyListings_WithPayoutAndCompany_ButNoAddress()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var listing = context.Publish();

        var page = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(), CancellationToken.None);

        Assert.True(page.ProfileReady);
        var item = Assert.Single(page.Items);
        Assert.Equal(listing.Id, item.Id);
        Assert.True(item.Fits);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", item.CompanyName);
        Assert.Equal(17_945m, item.DriverPayout);
        Assert.Equal(46.61m, item.PayoutPerKm);
        Assert.InRange(item.DistanceToPickupKm, 0.5, 2);
        Assert.Equal(40.22, item.Pickup.Latitude);
        Assert.DoesNotContain(typeof(MarketStop).GetProperties(), p => p.Name.Contains("Address", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Search_HidesListingsThatDoNotFit_UnlessTheFilterIsOff()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        context.Publish();
        context.Publish(d => d with { CargoType = CargoType.ColdChain, RequiredTrailer = TrailerType.Reefer });

        var matching = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(), CancellationToken.None);
        var all = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(matchOnly: false), CancellationToken.None);

        Assert.Single(matching.Items);
        Assert.Equal(1, matching.HiddenCount);
        Assert.Equal(2, all.Items.Count);
        var cold = all.Items.Single(i => !i.Fits);
        Assert.Equal([FitRule.Trailer, FitRule.CargoType], cold.Unmet);
    }

    [Fact]
    public async Task Search_FiltersByDestination_AndSorts()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var ankara = context.Publish(d => d with { Freight = 15_000m });
        context.Publish(d => d with
        {
            Delivery = Shift(d.Delivery, 41.0, 28.98, "İstanbul", "Beyoğlu", Region.Marmara),
            Freight = 25_000m,
        });

        var toAnkara = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(province: "Ankara"), CancellationToken.None);
        var nearSincan = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(destLat: 39.97, destLng: 32.56), CancellationToken.None);
        var byPayout = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(sort: MarketSort.Payout), CancellationToken.None);

        Assert.Equal(ankara.Id, Assert.Single(toAnkara.Items).Id);
        Assert.Equal(ankara.Id, Assert.Single(nearSincan.Items).Id);
        Assert.Equal([24_250m, 14_550m], byPayout.Items.Select(i => i.DriverPayout));
    }

    [Fact]
    public async Task TurkeyTimes_AreSentToTheDatabaseInUtc()
    {
        var context = new MarketTestContext();
        var input = MarketTestContext.Search() with { From = TestData.Now.ToOffset(TurkeyTime.Offset), Until = TestData.Now.AddDays(2).ToOffset(TurkeyTime.Offset) };

        await context.Service.SearchAsync(context.Driver.Id, input, CancellationToken.None);

        var criteria = Assert.Single(context.Market.Calls);
        Assert.Equal(TimeSpan.Zero, criteria.From.Offset);
        Assert.Equal(TimeSpan.Zero, criteria.Until.Offset);
        Assert.Equal(TestData.Now, criteria.From);
    }

    [Fact]
    public async Task DriverWithoutPreferences_SeesNothingMatching_ButCanBrowse()
    {
        var context = new MarketTestContext();
        context.Publish();

        var matching = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(), CancellationToken.None);
        var all = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(matchOnly: false), CancellationToken.None);

        Assert.False(matching.ProfileReady);
        Assert.Empty(matching.Items);
        Assert.False(Assert.Single(all.Items).Fits);
    }

    [Theory]
    [InlineData(UserRole.Shipper, true, "şoförler içindir")]
    [InlineData(UserRole.Driver, false, "onaylanınca")]
    public async Task OnlyActiveDrivers_CanSearch(UserRole role, bool active, string message)
    {
        var context = new MarketTestContext(role, active);

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Forbidden, error.Code);
        Assert.Contains(message, error.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(0, 7, "Yarıçap")]
    [InlineData(50, 20, "en fazla 15 gün")]
    [InlineData(50, -1, "Tarih aralığı")]
    public async Task InvalidCriteria_AreRejected(int radius, int days, string message)
    {
        var context = new MarketTestContext();
        var input = MarketTestContext.Search() with { RadiusKm = radius, Until = TestData.Now.AddDays(days) };

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.SearchAsync(context.Driver.Id, input, CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Contains(message, error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Detail_ExplainsTheFit_AndSuggestsReturnLoads()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var listing = context.Publish();
        var back = context.Publish(d => d with
        {
            Pickup = Shift(d.Pickup, 39.97, 32.6, "Ankara", "Etimesgut", Region.CentralAnatolia) with { From = TestData.Now.AddDays(3), To = TestData.Now.AddDays(3).AddHours(4) },
            Delivery = Shift(d.Delivery, 40.19, 29.06, "Bursa", "Osmangazi", Region.Marmara) with { From = TestData.Now.AddDays(4), To = TestData.Now.AddDays(4).AddHours(4) },
        });
        context.Publish(d => d with
        {
            Pickup = Shift(d.Pickup, 39.95, 32.7, "Ankara", "Yenimahalle", Region.CentralAnatolia) with { From = TestData.Now.AddDays(3), To = TestData.Now.AddDays(3).AddHours(4) },
            Delivery = Shift(d.Delivery, 40.19, 29.06, "Bursa", "Osmangazi", Region.Marmara) with { From = TestData.Now.AddDays(4), To = TestData.Now.AddDays(4).AddHours(4) },
            CargoType = CargoType.ColdChain,
            RequiredTrailer = TrailerType.Reefer,
        });

        var detail = await context.Service.DetailAsync(context.Driver.Id, listing.Id, Geo.At(40.2, 28.95), CancellationToken.None);

        Assert.Equal(6, detail.MinTransitHours);
        Assert.All(detail.Checks, check => Assert.True(check.Ok));
        Assert.Equal(TrailerType.Curtainsider, detail.Driver!.Trailer);
        Assert.Equal(back.Id, Assert.Single(detail.ReturnLoads).Id);
        Assert.InRange(detail.Listing.DistanceToPickupKm, 0.5, 2);
    }

    [Fact]
    public async Task Detail_OfAClosedListing_IsNotFound()
    {
        var context = new MarketTestContext();
        var listing = context.Publish();
        listing.Cancel();

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.DetailAsync(context.Driver.Id, listing.Id, null, CancellationToken.None));
        var missing = await Assert.ThrowsAsync<AppException>(() => context.Service.DetailAsync(context.Driver.Id, Guid.NewGuid(), null, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, error.Code);
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
    }

    [Fact]
    public async Task AdrLoad_FitsOnlyWithAValidAdrDocument()
    {
        var context = new MarketTestContext();
        context.Vehicles.Add(Vehicle.Register(context.Driver.Id, "34 KL 1234", TrailerType.Tanker, 26m));
        var profile = DriverProfile.CreateFor(context.Driver.Id);
        profile.UpdatePreferences(TrailerType.Tanker, [AdrClass.FlammableLiquids], [CargoType.LiquidBulk], [Region.Marmara, Region.CentralAnatolia], 1000);
        context.Users.AddDriverProfile(profile);
        var listing = context.Publish(d => d with { CargoType = CargoType.LiquidBulk, RequiredTrailer = TrailerType.Tanker, AdrClass = AdrClass.FlammableLiquids });

        var withoutDocument = await context.Service.DetailAsync(context.Driver.Id, listing.Id, null, CancellationToken.None);
        var adr = Document.Upload(context.Driver, DocumentType.Adr, DateOnly.FromDateTime(TestData.Now.AddYears(1).DateTime), [new StoredFile("k", "image/jpeg", 10)], TestData.Now);
        adr.Approve(Guid.NewGuid(), TestData.Now);
        context.Documents.Add(adr);
        var withDocument = await context.Service.DetailAsync(context.Driver.Id, listing.Id, null, CancellationToken.None);

        Assert.Equal([FitRule.Adr], withoutDocument.Listing.Unmet);
        Assert.True(withDocument.Listing.Fits);
        Assert.True(withDocument.Driver!.AdrDocumentValid);
    }

    /// <summary>UC-03 adım 4 + UC-06: işvereni yüksek puanlı ilan önce; puansız işveren sonda, puanı boş gelir.</summary>
    [Fact]
    public async Task Search_SortsByShipperRating_AndShowsTheAverage()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var unratedShipper = Guid.NewGuid();
        var lowShipper = Guid.NewGuid();
        var topShipper = Guid.NewGuid();
        var unrated = context.Publish(company: "Yeni Firma A.Ş.", shipper: unratedShipper);
        var low = context.Publish(company: "Orta Lojistik", shipper: lowShipper);
        var top = context.Publish(company: "Güvenilir Nakliyat", shipper: topShipper);
        Rate(context, lowShipper, 3);
        Rate(context, topShipper, 5);
        Rate(context, topShipper, 4);

        var page = await context.Service.SearchAsync(context.Driver.Id, MarketTestContext.Search(sort: MarketSort.ShipperRating), CancellationToken.None);

        Assert.Equal([top.Id, low.Id, unrated.Id], page.Items.Select(i => i.Id));
        var first = page.Items[0];
        Assert.Equal(4.5, first.ShipperRating);
        Assert.Equal(2, first.ShipperRatingCount);
        Assert.Null(page.Items[2].ShipperRating);
        Assert.Equal(0, page.Items[2].ShipperRatingCount);
    }

    private static void Rate(MarketTestContext context, Guid shipperId, int overall)
    {
        var job = TestData.CompletedJob(Guid.NewGuid(), shipperId);
        context.Ratings.Add(Rating.Give(job, job.DriverId, new RatingScores(overall, overall, overall, overall), null, TestData.Now));
    }

    /// <summary>Ankara Sincan'dan (teslim noktası) Bursa'ya, teslimden birkaç saat sonra yüklenecek dönüş ilanı.</summary>
    private static ListingDraft ReturnDraft(ListingDraft d, double lat = 39.97, double lng = 32.60, decimal freight = 18_500m) => d with
    {
        Pickup = Shift(d.Pickup, lat, lng, "Ankara", "Sincan", Region.CentralAnatolia) with { From = TestData.Now.AddDays(2).AddHours(6), To = TestData.Now.AddDays(2).AddHours(9) },
        Delivery = Shift(d.Delivery, 40.2156, 28.9408, "Bursa", "Nilüfer", Region.Marmara) with { From = TestData.Now.AddDays(3), To = TestData.Now.AddDays(3).AddHours(6) },
        Freight = freight,
    };

    /// <summary>UC-11: şoförün işinin teslim noktasından çıkan uygun ilanlar, yakın olan önce; uzak ve uymayan yok.</summary>
    [Fact]
    public async Task ReturnLoads_StartNearTheDelivery_AndFitTheDriver()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var outbound = context.Publish();
        var job = Job.Match(outbound.Id, context.Driver.Id, outbound.ShipperId, outbound.Freight, 0.03m, TestData.Now);
        context.Jobs.Add(job);
        var near = context.Publish(d => ReturnDraft(d));
        var farther = context.Publish(d => ReturnDraft(d, lat: 40.05, lng: 32.75, freight: 25_000m));
        context.Publish(d => ReturnDraft(d) with { CargoType = CargoType.ColdChain, RequiredTrailer = TrailerType.Reefer });
        context.Publish(d => ReturnDraft(d, lat: 41.0, lng: 28.98));

        var list = await context.Service.ReturnLoadsForJobAsync(context.Driver.Id, job.Id, CancellationToken.None);

        Assert.Equal([near.Id, farther.Id], list.Select(item => item.Id));
        Assert.All(list, item => Assert.True(item.Fits));
        Assert.InRange(list[0].DistanceToPickupKm, 0, 10);
    }

    [Fact]
    public async Task ReturnLoads_AreOnlyForTheDriversOngoingJob()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var outbound = context.Publish();
        var job = Job.Match(outbound.Id, context.Driver.Id, outbound.ShipperId, outbound.Freight, 0.03m, TestData.Now);
        context.Jobs.Add(job);

        var stranger = await Assert.ThrowsAsync<AppException>(() => context.Service.ReturnLoadsForJobAsync(Guid.NewGuid(), job.Id, CancellationToken.None));
        job.Cancel(TestData.Now);
        var cancelled = await Assert.ThrowsAsync<AppException>(() => context.Service.ReturnLoadsForJobAsync(context.Driver.Id, job.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, stranger.Code);
        Assert.Equal(AppErrorCode.Conflict, cancelled.Code);
    }

    /// <summary>H15: askıya alınan işverenin ilanı şoföre açılmaz ve talep alamaz.</summary>
    [Fact]
    public async Task ListingOfASuspendedShipper_IsHiddenFromDrivers()
    {
        var context = new MarketTestContext();
        context.SavePreferences();
        var shipper = context.AddShipper();
        var listing = context.Publish(shipper: shipper.Id);
        shipper.Suspend("Sahte belge şüphesi.");

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.DetailAsync(context.Driver.Id, listing.Id, null, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, error.Code);
    }
}
