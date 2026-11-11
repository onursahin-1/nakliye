using Nakliye.Application.Abstractions;
using Nakliye.Domain.Common;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Market;

/// <summary>Şoförün aracını, tercihlerini ve ADR belgesini ilan kurallarıyla karşılaştırılacak biçimde okur (UC-03, UC-04).</summary>
internal static class DriverFitReader
{
    /// <summary>Aracı ve tercihleri kayıtlı değilse null (UC-01 tamamlanmamış).</summary>
    public static async Task<DriverFit?> ReadAsync(
        IUserRepository users,
        IVehicleRepository vehicles,
        IDocumentRepository documents,
        DateTimeOffset now,
        Guid driverId,
        CancellationToken cancellationToken)
    {
        var vehicle = await vehicles.FindForDriverAsync(driverId, cancellationToken);
        var profile = await users.FindDriverProfileAsync(driverId, cancellationToken);
        if (vehicle is null || profile is null || profile.CargoTypes.Count == 0)
        {
            return null;
        }

        var today = DateOnly.FromDateTime(now.ToOffset(TurkeyTime.Offset).DateTime);
        var adr = (await documents.ListForUserAsync(driverId, cancellationToken)).FirstOrDefault(d => d.Type == DocumentType.Adr);
        return new DriverFit(
            vehicle.TrailerType,
            vehicle.CapacityTons,
            profile.CargoTypes,
            profile.AdrClasses,
            adr?.IsValidOn(today) == true,
            profile.Regions,
            profile.MaxDistanceKm);
    }
}
