using Nakliye.Application.Common;
using Nakliye.Application.Preferences;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

internal sealed class PreferencesTestContext
{
    public PreferencesTestContext(UserRole role = UserRole.Driver)
    {
        User = User.Register("+905321234567", role, TestData.Now);
        Users.Add(User);
        if (role == UserRole.Driver)
        {
            Users.AddDriverProfile(DriverProfile.CreateFor(User.Id));
        }

        Market = new FakeMarketQuery(Listings);
        Service = new PreferencesService(Users, Vehicles, Documents, Market, UnitOfWork, Clock);
    }

    public User User { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeVehicleRepository Vehicles { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public FakeListingRepository Listings { get; } = new();

    public FakeMarketQuery Market { get; }

    public PreferencesService Service { get; }

    public static PreferencesInput Input(
        TrailerType trailer = TrailerType.Curtainsider,
        AdrClass[]? adr = null,
        CargoType[]? cargo = null,
        string plate = "16 MK 482") =>
        new(new VehicleInput(plate, trailer, 26m), adr ?? [], cargo ?? [CargoType.GeneralPallet, CargoType.DryFood], [Region.Marmara, Region.Aegean], 1200);

    /// <summary>Şoföre ADR belgesi ekler; isteğe göre onaylar.</summary>
    public Document AddAdr(DateOnly validUntil, bool approve)
    {
        var adr = Document.Upload(User, DocumentType.Adr, validUntil, [new StoredFile($"documents/adr-{Guid.NewGuid():N}.jpg", "image/jpeg", 3)], TestData.Now);
        if (approve)
        {
            adr.Approve(Guid.NewGuid(), TestData.Now);
        }

        Documents.Add(adr);
        return adr;
    }
}

/// <summary>UC-01 yük tercihleri (test planı TC-15).</summary>
public sealed class PreferencesServiceTests
{
    private static readonly CancellationToken None = CancellationToken.None;
    private static readonly DateOnly NextYear = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    [Fact]
    public async Task NewDriver_HasNoVehicle_AndGetsCompatibilityTable()
    {
        var ctx = new PreferencesTestContext();

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);

        Assert.Null(view.Vehicle);
        Assert.Equal(AdrDocumentState.None, view.AdrDocument.State);
        Assert.Equal(Enum.GetValues<TrailerType>().Length, view.Compatibility.Count);
        Assert.Equal([CargoType.LiquidBulk], view.Compatibility.Single(c => c.TrailerType == TrailerType.Tanker).CargoTypes);
    }

    [Fact]
    public async Task PendingDriver_SavesVehicleAndPreferences()
    {
        var ctx = new PreferencesTestContext();

        var view = await ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(), None);

        Assert.Equal(new VehicleView("16MK482", TrailerType.Curtainsider, 26m), view.Vehicle);
        Assert.Equal([CargoType.GeneralPallet, CargoType.DryFood], view.CargoTypes);
        Assert.Equal(1200, view.MaxDistanceKm);
        Assert.Equal(1, ctx.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task SavingAgain_UpdatesTheSingleVehicle()
    {
        var ctx = new PreferencesTestContext();
        await ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(), None);

        await ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(TrailerType.Reefer, cargo: [CargoType.ColdChain], plate: "34 ABC 1234"), None);

        var vehicle = Assert.Single(ctx.Vehicles.Items);
        Assert.Equal("34ABC1234", vehicle.Plate);
        Assert.Equal(TrailerType.Reefer, vehicle.TrailerType);
    }

    [Fact]
    public async Task IncompatibleCargo_IsRejected_AndNothingIsSaved()
    {
        var ctx = new PreferencesTestContext();

        await Assert.ThrowsAsync<DomainException>(() =>
            ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(cargo: [CargoType.ColdChain]), None));

        Assert.Equal(0, ctx.UnitOfWork.SaveCount);
    }

    [Fact]
    public async Task PlateOfAnotherDriver_IsConflict()
    {
        var ctx = new PreferencesTestContext();
        ctx.Vehicles.Add(Vehicle.Register(Guid.NewGuid(), "16MK482", TrailerType.Flatbed, 20m));

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(), None));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
    }

    [Fact]
    public async Task AdrClasses_NeedAnApprovedValidAdrDocument()
    {
        var ctx = new PreferencesTestContext();
        var input = PreferencesTestContext.Input(TrailerType.Tanker, [AdrClass.FlammableLiquids], [CargoType.LiquidBulk]);

        var none = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SaveAsync(ctx.User.Id, input, None));
        Assert.Equal(AppErrorCode.Validation, none.Code);

        ctx.AddAdr(NextYear, approve: false);
        Assert.Equal(AdrDocumentState.Pending, (await ctx.Service.GetAsync(ctx.User.Id, None)).AdrDocument.State);
        await Assert.ThrowsAsync<AppException>(() => ctx.Service.SaveAsync(ctx.User.Id, input, None));
    }

    [Fact]
    public async Task AdrClasses_AreSaved_WithValidDocument_AndBlockedOnceItExpires()
    {
        var ctx = new PreferencesTestContext();
        ctx.AddAdr(NextYear, approve: true);
        var input = PreferencesTestContext.Input(TrailerType.Tanker, [AdrClass.FlammableLiquids], [CargoType.LiquidBulk]);

        var view = await ctx.Service.SaveAsync(ctx.User.Id, input, None);
        Assert.Equal([AdrClass.FlammableLiquids], view.AdrClasses);
        Assert.Equal(new AdrDocumentInfo(AdrDocumentState.Valid, NextYear), view.AdrDocument);

        ctx.Clock.Advance(TimeSpan.FromDays(400));
        Assert.Equal(AdrDocumentState.Expired, (await ctx.Service.GetAsync(ctx.User.Id, None)).AdrDocument.State);
        await Assert.ThrowsAsync<AppException>(() => ctx.Service.SaveAsync(ctx.User.Id, input, None));
    }

    [Fact]
    public async Task Shipper_CannotUsePreferences()
    {
        var ctx = new PreferencesTestContext(UserRole.Shipper);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetAsync(ctx.User.Id, None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
    }

    [Fact]
    public async Task MissingProfile_IsCreatedOnFirstUse()
    {
        var ctx = new PreferencesTestContext();
        ctx.Users.Profiles.Clear();

        await ctx.Service.SaveAsync(ctx.User.Id, PreferencesTestContext.Input(), None);

        Assert.Single(ctx.Users.Profiles);
    }

    [Fact]
    public async Task Preview_CountsOpenListingsThatFitTheUnsavedInput()
    {
        var ctx = new PreferencesTestContext();
        // Kuru gıda, Marmara → İç Anadolu, 385 km, tenteli (TestData.Draft).
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now));
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft() with { CargoType = CargoType.Fragile }, TestData.Now));
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft() with { RequiredTrailer = TrailerType.Reefer }, TestData.Now));
        var input = PreferencesTestContext.Input() with { Regions = [Region.Marmara, Region.CentralAnatolia] };

        var preview = await ctx.Service.PreviewAsync(ctx.User.Id, input, None);

        Assert.Equal(1, preview.MatchingListings);
        var wider = await ctx.Service.PreviewAsync(ctx.User.Id, input with { CargoTypes = [CargoType.DryFood, CargoType.Fragile] }, None);
        Assert.Equal(2, wider.MatchingListings);
        Assert.Equal(0, ctx.UnitOfWork.SaveCount);
        Assert.Null(await ctx.Vehicles.FindForDriverAsync(ctx.User.Id, None));
    }

    /// <summary>İnceleme (PR #71): sayı ilk sayfada kesilmez; uyan ilanlar 1.000'den sonra gelse de sayılır.</summary>
    [Fact]
    public async Task Preview_CountsFittingListingsBeyondTheFirstThousand()
    {
        var ctx = new PreferencesTestContext();
        for (var i = 0; i < 1200; i++)
        {
            ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft() with { RequiredTrailer = TrailerType.Reefer }, TestData.Now));
        }

        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now));
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now));
        var input = PreferencesTestContext.Input() with { Regions = [Region.Marmara, Region.CentralAnatolia] };

        var preview = await ctx.Service.PreviewAsync(ctx.User.Id, input, None);

        Assert.Equal(2, preview.MatchingListings);
        Assert.Equal(3, ctx.Market.OpenPagesRead);
    }

    [Fact]
    public async Task Preview_IgnoresAdrClassesWithoutValidDocument()
    {
        var ctx = new PreferencesTestContext();
        ctx.Listings.Add(Listing.Publish(Guid.NewGuid(), TestData.Draft() with { AdrClass = AdrClass.FlammableLiquids }, TestData.Now));
        var input = PreferencesTestContext.Input(adr: [AdrClass.FlammableLiquids]) with { Regions = [Region.Marmara, Region.CentralAnatolia] };

        Assert.Equal(0, (await ctx.Service.PreviewAsync(ctx.User.Id, input, None)).MatchingListings);

        ctx.AddAdr(NextYear, approve: true);
        Assert.Equal(1, (await ctx.Service.PreviewAsync(ctx.User.Id, input, None)).MatchingListings);
    }
}
