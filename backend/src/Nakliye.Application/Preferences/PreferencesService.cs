using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Preferences;

/// <summary>
/// UC-01: şoförün aracı ve yük tercihleri. Onay bekleyen şoför de doldurabilir (ekip kararı, 26 Ekim);
/// ilanlar hesap onaylanınca bu tercihlere göre listelenir.
/// </summary>
public sealed class PreferencesService(
    IUserRepository users,
    IVehicleRepository vehicles,
    IDocumentRepository documents,
    IMarketQuery market,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Önizlemede açık ilanlar bu büyüklükte sayfalarla okunur; hepsi taranır, sayı bir sınırla kesilmez.</summary>
    public const int PreviewPageSize = 500;

    public async Task<PreferencesView> GetAsync(Guid driverId, CancellationToken cancellationToken)
    {
        var (_, profile) = await LoadDriverAsync(driverId, cancellationToken);
        return await BuildViewAsync(driverId, profile, cancellationToken);
    }

    public async Task<PreferencesView> SaveAsync(Guid driverId, PreferencesInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(input.Vehicle);
        var (_, profile) = await LoadDriverAsync(driverId, cancellationToken);

        var plate = Vehicle.NormalizePlate(input.Vehicle.Plate);
        if (await vehicles.IsPlateTakenAsync(plate, driverId, cancellationToken))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu plaka başka bir şoförün aracında kayıtlı.");
        }

        if (input.AdrClasses.Count > 0 && (await AdrStateAsync(driverId, cancellationToken)).State != AdrDocumentState.Valid)
        {
            throw new AppException(AppErrorCode.Validation, "ADR sınıfı seçmek için onaylı ve süresi geçmemiş ADR belgesi gerekir.");
        }

        await SaveVehicleAsync(driverId, input.Vehicle, cancellationToken);
        profile.UpdatePreferences(input.Vehicle.TrailerType, input.AdrClasses, input.CargoTypes, input.Regions, input.MaxDistanceKm);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await BuildViewAsync(driverId, profile, cancellationToken);
    }

    /// <summary>
    /// Tercihleri kaydetmeden, bu araç ve tercihlerle yayındaki kaç ilanın uyduğunu sayar ("Uygula · 27 ilan").
    /// Konum ve tarih süzgeci yoktur; ADR sınıfları yalnızca geçerli ADR belgesiyle sayılır. Plaka denetlenmez.
    /// </summary>
    public async Task<PreferencesPreview> PreviewAsync(Guid driverId, PreferencesInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(input.Vehicle);
        await LoadDriverAsync(driverId, cancellationToken);
        var adrValid = (await AdrStateAsync(driverId, cancellationToken)).State == AdrDocumentState.Valid;
        var fit = new DriverFit(
            input.Vehicle.TrailerType,
            input.Vehicle.CapacityTons,
            input.CargoTypes,
            adrValid ? input.AdrClasses : [],
            adrValid,
            input.Regions,
            input.MaxDistanceKm);
        var now = clock.UtcNow;
        var matching = 0;
        for (var skip = 0; ; skip += PreviewPageSize)
        {
            var page = await market.ListOpenAsync(now, skip, PreviewPageSize, cancellationToken);
            matching += page.Count(listing => ListingFit.Unmet(listing, fit).Count == 0);
            if (page.Count < PreviewPageSize)
            {
                return new PreferencesPreview(matching);
            }
        }
    }

    private async Task SaveVehicleAsync(Guid driverId, VehicleInput input, CancellationToken cancellationToken)
    {
        var vehicle = await vehicles.FindForDriverAsync(driverId, cancellationToken);
        if (vehicle is null)
        {
            vehicles.Add(Vehicle.Register(driverId, input.Plate, input.TrailerType, input.CapacityTons));
        }
        else
        {
            vehicle.Update(input.Plate, input.TrailerType, input.CapacityTons);
        }
    }

    private async Task<(User User, DriverProfile Profile)> LoadDriverAsync(Guid driverId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(driverId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        if (user.Role != UserRole.Driver)
        {
            throw new AppException(AppErrorCode.Forbidden, "Yük tercihleri yalnızca şoförler içindir.");
        }

        var profile = await users.FindDriverProfileAsync(driverId, cancellationToken);
        if (profile is null)
        {
            // Kayıtta oluşturulur; eski kayıtlar için burada tamamlanır.
            profile = DriverProfile.CreateFor(driverId);
            users.AddDriverProfile(profile);
        }

        return (user, profile);
    }

    private async Task<AdrDocumentInfo> AdrStateAsync(Guid driverId, CancellationToken cancellationToken)
    {
        var adr = (await documents.ListForUserAsync(driverId, cancellationToken)).SingleOrDefault(d => d.Type == DocumentType.Adr);
        var today = DateOnly.FromDateTime(clock.UtcNow.UtcDateTime);
        var state = adr switch
        {
            null => AdrDocumentState.None,
            { Status: DocumentStatus.Pending } => AdrDocumentState.Pending,
            { Status: DocumentStatus.Rejected } => AdrDocumentState.Rejected,
            _ when adr.IsValidOn(today) => AdrDocumentState.Valid,
            _ => AdrDocumentState.Expired,
        };
        return new AdrDocumentInfo(state, adr?.ValidUntil);
    }

    private async Task<PreferencesView> BuildViewAsync(Guid driverId, DriverProfile profile, CancellationToken cancellationToken)
    {
        var vehicle = await vehicles.FindForDriverAsync(driverId, cancellationToken);
        return new PreferencesView(
            vehicle is null ? null : new VehicleView(vehicle.Plate, vehicle.TrailerType, vehicle.CapacityTons),
            profile.AdrClasses,
            profile.CargoTypes,
            profile.Regions,
            profile.MaxDistanceKm,
            await AdrStateAsync(driverId, cancellationToken),
            Enum.GetValues<TrailerType>().Select(t => new TrailerCargo(t, TrailerCompatibility.CargoFor(t))).ToList());
    }
}
