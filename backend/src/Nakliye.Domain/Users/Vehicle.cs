using System.Text.RegularExpressions;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;

namespace Nakliye.Domain.Users;

/// <summary>Şoförün aracı (UC-01). Bir şoförün birden fazla aracı olabilir.</summary>
public sealed partial class Vehicle : Entity
{
    public const decimal MaxCapacityTons = 40m;

    private Vehicle(Guid id, Guid driverId, string plate, TrailerType trailerType, decimal capacityTons)
        : base(id)
    {
        DriverId = driverId;
        Plate = plate;
        TrailerType = trailerType;
        CapacityTons = capacityTons;
    }

    private Vehicle()
    {
    }

    public Guid DriverId { get; private set; }

    /// <summary>Boşluksuz, büyük harfli plaka, ör. 16MK482.</summary>
    public string Plate { get; private set; } = string.Empty;

    public TrailerType TrailerType { get; private set; }

    public decimal CapacityTons { get; private set; }

    public static Vehicle Register(Guid driverId, string plate, TrailerType trailerType, decimal capacityTons) =>
        new(Guid.NewGuid(), Guard.NotEmpty(driverId, "Şoför"), NormalizePlate(plate), CheckTrailer(trailerType), CheckCapacity(capacityTons));

    /// <summary>UC-01: şoför aracını değiştirir (şoför başına tek araç tutulur).</summary>
    public void Update(string plate, TrailerType trailerType, decimal capacityTons)
    {
        Plate = NormalizePlate(plate);
        TrailerType = CheckTrailer(trailerType);
        CapacityTons = CheckCapacity(capacityTons);
    }

    private static decimal CheckCapacity(decimal capacityTons)
    {
        Guard.Positive(capacityTons, "Kapasite");
        Guard.Against(capacityTons > MaxCapacityTons, $"Kapasite en fazla {MaxCapacityTons} ton olabilir.");
        return capacityTons;
    }

    private static TrailerType CheckTrailer(TrailerType trailerType)
    {
        Guard.Against(!Enum.IsDefined(trailerType), "Dorse tipi geçersiz.");
        return trailerType;
    }

    public static string NormalizePlate(string plate)
    {
        var compact = string.Concat((plate ?? string.Empty).Where(c => !char.IsWhiteSpace(c))).ToUpperInvariant();
        Guard.Against(!TurkishPlate().IsMatch(compact), "Plaka geçersiz (ör. 16 MK 482).");
        return compact;
    }

    [GeneratedRegex(@"^(0[1-9]|[1-7][0-9]|8[01])[A-Z]{1,3}\d{2,4}$")]
    private static partial Regex TurkishPlate();
}
