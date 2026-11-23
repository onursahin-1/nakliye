using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Domain;

/// <summary>UC-01: dorse–yük uyumu (5a), mesafe sınırı ve araç bilgisi.</summary>
public sealed class PreferenceRuleTests
{
    [Theory]
    [InlineData(TrailerType.Reefer, CargoType.ColdChain, true)]
    [InlineData(TrailerType.Curtainsider, CargoType.ColdChain, false)]
    [InlineData(TrailerType.Tanker, CargoType.LiquidBulk, true)]
    [InlineData(TrailerType.Tanker, CargoType.GeneralPallet, false)]
    [InlineData(TrailerType.Lowbed, CargoType.Oversize, true)]
    [InlineData(TrailerType.BoxTrailer, CargoType.Oversize, false)]
    [InlineData(TrailerType.Flatbed, CargoType.GeneralPallet, true)]
    public void Compatibility_Table(TrailerType trailer, CargoType cargo, bool expected)
    {
        Assert.Equal(expected, TrailerCompatibility.CanCarry(trailer, cargo));
    }

    [Fact]
    public void EveryTrailer_CanCarrySomething()
    {
        Assert.All(Enum.GetValues<TrailerType>(), trailer => Assert.NotEmpty(TrailerCompatibility.CargoFor(trailer)));
    }

    [Fact]
    public void IncompatibleCargo_IsRejected()
    {
        var profile = DriverProfile.CreateFor(Guid.NewGuid());

        var ex = Assert.Throws<DomainException>(() =>
            profile.UpdatePreferences(TrailerType.Curtainsider, [], [CargoType.DryFood, CargoType.ColdChain], [Region.Marmara], 800));

        Assert.Contains("dorsesiyle taşınamaz", ex.Message, StringComparison.Ordinal);
        Assert.Empty(profile.CargoTypes);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(DriverProfile.MaxDistanceLimitKm + 1)]
    public void Distance_MustBeInRange(int km)
    {
        var profile = DriverProfile.CreateFor(Guid.NewGuid());

        Assert.Throws<DomainException>(() => profile.UpdatePreferences(TrailerType.Reefer, [], [CargoType.ColdChain], [Region.Aegean], km));
    }

    [Fact]
    public void UndefinedEnumValues_AreRejected()
    {
        var profile = DriverProfile.CreateFor(Guid.NewGuid());

        Assert.Throws<DomainException>(() => profile.UpdatePreferences(TrailerType.Reefer, [], [CargoType.ColdChain], [(Region)42], 500));
    }

    [Fact]
    public void Vehicle_Update_ValidatesLikeRegister()
    {
        var vehicle = Vehicle.Register(Guid.NewGuid(), "16 MK 482", TrailerType.Curtainsider, 26m);

        vehicle.Update("34 abc 1234", TrailerType.Reefer, 24m);

        Assert.Equal("34ABC1234", vehicle.Plate);
        Assert.Equal(TrailerType.Reefer, vehicle.TrailerType);
        Assert.Throws<DomainException>(() => vehicle.Update("34ABC1234", TrailerType.Reefer, 0m));
        Assert.Throws<DomainException>(() => vehicle.Update("34ABC1234", (TrailerType)9, 10m));
    }
}
