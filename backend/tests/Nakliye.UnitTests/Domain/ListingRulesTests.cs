using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;

namespace Nakliye.UnitTests.Domain;

/// <summary>UC-02: ilanın yer, zaman ve yük kuralları (3a, 4a, dorse–yük uyumu).</summary>
public sealed class ListingRulesTests
{
    [Fact]
    public void Publish_KeepsProvinceDistrictAndRegion()
    {
        var listing = Listing.Publish(Guid.NewGuid(), TestData.Draft(), TestData.Now);

        Assert.Equal("Bursa", listing.PickupProvince);
        Assert.Equal("Nilüfer", listing.PickupDistrict);
        Assert.Equal(Region.Marmara, listing.PickupRegion);
        Assert.Equal(Region.CentralAnatolia, listing.DeliveryRegion);
    }

    [Fact]
    public void Publish_StoresTimesInUtc()
    {
        var draft = TestData.Draft();
        var local = draft.Pickup.From.ToOffset(TurkeyTime.Offset);
        draft = draft with { Pickup = draft.Pickup with { From = local } };

        var listing = Listing.Publish(Guid.NewGuid(), draft, TestData.Now);

        Assert.Equal(TimeSpan.Zero, listing.PickupFrom.Offset);
        Assert.Equal(local, listing.PickupFrom);
    }

    [Theory]
    [InlineData(70, 1)]
    [InlineData(71, 2)]
    [InlineData(383, 6)]
    public void MinTransitHours_RoundsUpAtSeventyKmPerHour(int km, int hours)
    {
        Assert.Equal(hours, Listing.MinTransitHours(km));
    }

    [Fact]
    public void Publish_RejectsDeliveryTooSoonForTheDistance()
    {
        var draft = TestData.Draft();
        // 08:00'de (TSİ) yükleme, aynı gün 09:00–11:00 teslim; 383 km için en az 6 saat gerekir.
        var pickupFrom = new DateTimeOffset(2026, 11, 11, 8, 0, 0, TurkeyTime.Offset);
        draft = draft with
        {
            DistanceKm = 383m,
            Pickup = draft.Pickup with { From = pickupFrom, To = pickupFrom.AddHours(4) },
            Delivery = draft.Delivery with { From = pickupFrom.AddHours(1), To = pickupFrom.AddHours(3) },
        };

        var ex = Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));

        Assert.Equal(
            "383 km yol yaklaşık 6 saat sürer: teslim en erken 11 Kas 14:00 olabilir. Teslim aralığını uzat ya da başka güne al.",
            ex.Message);
    }

    [Fact]
    public void Publish_AcceptsDeliveryExactlyAtTheEarliestTime()
    {
        var draft = TestData.Draft();
        var pickupFrom = new DateTimeOffset(2026, 11, 11, 8, 0, 0, TurkeyTime.Offset);
        draft = draft with
        {
            DistanceKm = 383m,
            Pickup = draft.Pickup with { From = pickupFrom, To = pickupFrom.AddHours(4) },
            Delivery = draft.Delivery with { From = pickupFrom.AddHours(2), To = pickupFrom.AddHours(6) },
        };

        Assert.Equal(ListingStatus.Published, Listing.Publish(Guid.NewGuid(), draft, TestData.Now).Status);
    }

    [Theory]
    [InlineData(TrailerType.Curtainsider, CargoType.ColdChain)]
    [InlineData(TrailerType.Tanker, CargoType.DryFood)]
    [InlineData(TrailerType.Lowbed, CargoType.GeneralPallet)]
    public void Publish_RejectsTrailerThatCannotCarryTheCargo(TrailerType trailer, CargoType cargo)
    {
        var draft = TestData.Draft() with { RequiredTrailer = trailer, CargoType = cargo };

        var ex = Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));

        Assert.Equal("Seçilen dorse bu yük türünü taşıyamaz.", ex.Message);
    }

    [Fact]
    public void Publish_RejectsTooShortAddress()
    {
        var draft = TestData.Draft();
        draft = draft with { Pickup = draft.Pickup with { Address = "OSB" } };

        Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));
    }

    [Fact]
    public void Publish_RejectsUndefinedAdrClass()
    {
        var draft = TestData.Draft() with { AdrClass = (AdrClass)12 };

        Assert.Throws<DomainException>(() => Listing.Publish(Guid.NewGuid(), draft, TestData.Now));
    }

    [Fact]
    public void Publish_AcceptsAdrCargo()
    {
        var draft = TestData.Draft() with { AdrClass = AdrClass.FlammableLiquids, CargoType = CargoType.LiquidBulk, RequiredTrailer = TrailerType.Tanker };

        Assert.Equal(AdrClass.FlammableLiquids, Listing.Publish(Guid.NewGuid(), draft, TestData.Now).AdrClass);
    }

    [Fact]
    public void StraightKm_BursaToAnkara_IsAbout306Km()
    {
        var km = Geo.StraightKm(Geo.At(40.2156, 28.9408), Geo.At(39.9659, 32.5627));

        Assert.InRange(km, 305, 312);
        Assert.Equal(0, Geo.StraightKm(Geo.At(40, 30), Geo.At(40, 30)), 6);
    }
}

/// <summary>UC-02 adım 5–7: önerilen aralık ve platform payı.</summary>
public sealed class FreightPricingTests
{
    [Fact]
    public void Suggest_UsesRatePerKmAndSpread_RoundedToTen()
    {
        var range = FreightPricing.Suggest(383m, 45m, 0.15m, 0.15m, adr: false, minimumFreight: 3000m);

        Assert.Equal(new PriceRange(14_650m, 17_240m, 19_820m), range);
        Assert.False(range.IsBelow(18_500m));
        Assert.True(range.IsBelow(12_000m));
    }

    [Fact]
    public void Suggest_AddsAdrSurcharge()
    {
        var plain = FreightPricing.Suggest(100m, 50m, 0.10m, 0.20m, adr: false, minimumFreight: 0m);
        var adr = FreightPricing.Suggest(100m, 50m, 0.10m, 0.20m, adr: true, minimumFreight: 0m);

        Assert.Equal(5_000m, plain.Base);
        Assert.Equal(6_000m, adr.Base);
    }

    [Fact]
    public void Suggest_NeverGoesBelowMinimumFreight()
    {
        Assert.Equal(3_000m, FreightPricing.Suggest(12m, 45m, 0.15m, 0.15m, adr: false, minimumFreight: 3000m).Base);
    }

    [Fact]
    public void Split_TakesPlatformFee_LikeJobMatch()
    {
        var split = FreightPricing.Split(18_500m, 0.03m);

        Assert.Equal(555m, split.PlatformFee);
        Assert.Equal(17_945m, split.DriverPayout);
    }

    [Theory]
    [InlineData(-0.01)]
    [InlineData(0.11)]
    public void Split_RejectsFeeRateOutsideLimits(decimal rate)
    {
        Assert.Throws<DomainException>(() => FreightPricing.Split(1000m, rate));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(-0.1)]
    public void Suggest_RejectsInvalidSpread(decimal spread)
    {
        Assert.Throws<DomainException>(() => FreightPricing.Suggest(100m, 45m, spread, 0m, adr: false, minimumFreight: 0m));
    }
}

/// <summary>Kullanıcıya gösterilen saat biçimi.</summary>
public sealed class TurkeyTimeTests
{
    [Fact]
    public void Format_ShowsTurkeyLocalTimeWithTurkishMonth()
    {
        Assert.Equal("29 Eki 14:00", TurkeyTime.Format(new DateTimeOffset(2026, 10, 29, 11, 0, 0, TimeSpan.Zero)));
        Assert.Equal("1 Oca 02:30", TurkeyTime.Format(new DateTimeOffset(2026, 12, 31, 23, 30, 0, TimeSpan.Zero)));
    }
}
