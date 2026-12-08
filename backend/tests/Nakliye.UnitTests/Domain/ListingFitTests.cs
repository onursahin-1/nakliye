using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;

namespace Nakliye.UnitTests.Domain;

/// <summary>UC-03: "Tercihlerime uygun" kuralları.</summary>
public sealed class ListingFitTests
{
    private static readonly Listing Listing = Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now);

    private static DriverFit Driver(
        TrailerType trailer = TrailerType.Curtainsider,
        decimal capacity = 26m,
        CargoType[]? cargo = null,
        Region[]? regions = null,
        int maxDistance = 1000,
        AdrClass[]? adr = null,
        bool adrDocument = false) =>
        new(trailer, capacity, cargo ?? [CargoType.DryFood, CargoType.GeneralPallet], adr ?? [], adrDocument,
            regions ?? [Region.Marmara, Region.CentralAnatolia], maxDistance);

    [Fact]
    public void MatchingDriver_PassesEveryRule()
    {
        var checks = ListingFit.Check(Listing, Driver());

        Assert.All(checks, check => Assert.True(check.Ok));
        Assert.DoesNotContain(checks, check => check.Rule == FitRule.Adr);
        Assert.Empty(ListingFit.Unmet(Listing, Driver()));
    }

    [Fact]
    public void EachRule_FailsOnItsOwn()
    {
        Assert.Equal([FitRule.Trailer], ListingFit.Unmet(Listing, Driver(trailer: TrailerType.Reefer)));
        Assert.Equal([FitRule.Capacity], ListingFit.Unmet(Listing, Driver(capacity: 12m)));
        Assert.Equal([FitRule.CargoType], ListingFit.Unmet(Listing, Driver(cargo: [CargoType.Fragile])));
        Assert.Equal([FitRule.Regions], ListingFit.Unmet(Listing, Driver(regions: [Region.Marmara])));
        Assert.Equal([FitRule.Distance], ListingFit.Unmet(Listing, Driver(maxDistance: 300)));
    }

    [Fact]
    public void AdrLoad_NeedsTheClassAndAValidDocument()
    {
        var adrListing = Listing.Publish(Guid.NewGuid(), TestData.Draft() with { AdrClass = AdrClass.FlammableLiquids }, TestData.Now);

        Assert.Equal([FitRule.Adr], ListingFit.Unmet(adrListing, Driver(adr: [AdrClass.FlammableLiquids])));
        Assert.Equal([FitRule.Adr], ListingFit.Unmet(adrListing, Driver(adr: [AdrClass.Gases], adrDocument: true)));
        Assert.Empty(ListingFit.Unmet(adrListing, Driver(adr: [AdrClass.FlammableLiquids], adrDocument: true)));
    }
}
