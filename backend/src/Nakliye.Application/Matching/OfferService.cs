using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Market;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Matching;

/// <summary>
/// UC-10 işveren tarafı: ilana uyan şoförleri listeler (adım 2) ve teklif gönderir (adım 4–5).
/// Kabul ve ret <see cref="MatchService"/>'tedir; eşleşme UC-04 ile aynı yoldan yapılır.
/// </summary>
public sealed class OfferService(
    IUserRepository users,
    IVehicleRepository vehicles,
    IDocumentRepository documents,
    IListingRepository listings,
    IJobRequestRepository requests,
    IJobRepository jobs,
    IRatingRepository ratings,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    public const int MaxCandidates = 30;

    /// <summary>4a: bir ilan için aynı anda en fazla bu kadar bekleyen teklif.</summary>
    public const int MaxOpenOffers = 10;

    /// <summary>
    /// Adım 2: dorsesi, belgeleri, tercihleri ilana uyan ve o tarihlerde başka işi olmayan aktif şoförler.
    /// Şoförlerin anlık konumu tutulmadığı için "yakınlık" yerine puan ve puan sayısına göre sıralanır (adım 3).
    /// </summary>
    public async Task<IReadOnlyList<CandidateView>> ListCandidatesAsync(Guid shipperId, Guid listingId, CancellationToken cancellationToken)
    {
        var listing = await OpenListingAsync(shipperId, listingId, cancellationToken);
        var now = clock.UtcNow;
        var existing = await requests.ListForListingAsync(listing.Id, cancellationToken);
        if (RequestExpiry.Apply(existing, now))
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var ids = await vehicles.ListActiveDriverIdsWithTrailerAsync(listing.RequiredTrailer, cancellationToken);
        var summaries = (await ratings.SummarizeAsync(ids, cancellationToken)).ToDictionary(summary => summary.UserId);
        var candidates = new List<CandidateView>();
        foreach (var driverId in ids)
        {
            if (await FitsAsync(driverId, listing, now, cancellationToken))
            {
                var request = existing.FirstOrDefault(item => item.DriverId == driverId);
                candidates.Add(await ViewOfAsync(driverId, request, summaries.GetValueOrDefault(driverId), cancellationToken));
            }
        }

        return candidates
            .OrderByDescending(view => view.Rating ?? 0)
            .ThenByDescending(view => view.RatingCount)
            .Take(MaxCandidates)
            .ToList();
    }

    /// <summary>Adım 4–5: şoföre teklif gider; şoför 2 saat içinde (ve yükleme bitmeden) yanıt vermezse düşer (6a).</summary>
    public async Task<CandidateView> SendOfferAsync(Guid shipperId, Guid listingId, Guid driverId, CancellationToken cancellationToken)
    {
        var listing = await OpenListingAsync(shipperId, listingId, cancellationToken);
        var now = clock.UtcNow;
        if (!await FitsAsync(driverId, listing, now, cancellationToken))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu şoför ilana uymuyor ya da o tarihlerde başka bir işi var.");
        }

        var existing = await requests.ListForListingAsync(listing.Id, cancellationToken);
        RequestExpiry.Apply(existing, now);
        if (existing.Count(item => item.Direction == JobRequestDirection.ShipperOffer && item.IsOpen(now)) >= MaxOpenOffers)
        {
            throw new AppException(AppErrorCode.Conflict, $"Bir ilan için aynı anda en fazla {MaxOpenOffers} teklif bekleyebilir.");
        }

        var request = Offer(existing.FirstOrDefault(item => item.DriverId == driverId), listing, driverId, now);
        // Aynı şoföre aynı anda iki teklif giderse (ilan, şoför) tekil indeksi ikincisini Conflict ile durdurur.
        await unitOfWork.SaveChangesAsync(cancellationToken);
        var summaries = await ratings.SummarizeAsync([driverId], cancellationToken);
        var summary = summaries.Count > 0 ? summaries[0] : null;
        return await ViewOfAsync(driverId, request, summary, cancellationToken);
    }

    private JobRequest Offer(JobRequest? existing, Listing listing, Guid driverId, DateTimeOffset now)
    {
        if (existing is null)
        {
            var created = JobRequest.Create(listing.Id, driverId, JobRequestDirection.ShipperOffer, now, listing.PickupTo);
            requests.Add(created);
            return created;
        }

        if (existing.Status is JobRequestStatus.Pending or JobRequestStatus.Accepted)
        {
            throw new AppException(AppErrorCode.Conflict, existing.Direction == JobRequestDirection.DriverRequest
                ? "Bu şoför zaten talep gönderdi; talebi onaylayabilirsin."
                : "Bu şoföre zaten teklif gönderdin.");
        }

        existing.ReopenAsOffer(now, listing.PickupTo);
        return existing;
    }

    /// <summary>R2: başka işverenin ilanı 404. Yalnızca yayındaki ve yüklemesi geçmemiş ilan için teklif gider.</summary>
    private async Task<Listing> OpenListingAsync(Guid shipperId, Guid listingId, CancellationToken cancellationToken)
    {
        var shipper = await users.FindByIdAsync(shipperId, cancellationToken);
        if (shipper is null || shipper.Role != UserRole.Shipper || shipper.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Teklifi yalnızca onaylı işveren gönderebilir.");
        }

        var listing = await listings.FindAsync(listingId, cancellationToken);
        if (listing is null || listing.ShipperId != shipperId)
        {
            throw new AppException(AppErrorCode.NotFound, "İlan bulunamadı.");
        }

        return listing.Status == ListingStatus.Published && listing.PickupTo > clock.UtcNow
            ? listing
            : throw new AppException(AppErrorCode.Conflict, "Bu ilan artık eşleşmeye açık değil.");
    }

    /// <summary>Şoför aktif, aracı ve tercihleri ilana uyuyor (FR-08) ve o saatlerde başka işi yok.</summary>
    private async Task<bool> FitsAsync(Guid driverId, Listing listing, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var driver = await users.FindByIdAsync(driverId, cancellationToken);
        if (driver is null || driver.Role != UserRole.Driver || driver.Status != UserStatus.Active)
        {
            return false;
        }

        var fit = await DriverFitReader.ReadAsync(users, vehicles, documents, now, driverId, cancellationToken);
        return fit is not null
            && ListingFit.Unmet(listing, fit).Count == 0
            && !await jobs.DriverIsBusyAsync(driverId, listing.PickupFrom, listing.DeliveryTo, cancellationToken);
    }

    private async Task<CandidateView> ViewOfAsync(Guid driverId, JobRequest? request, RatingSummary? summary, CancellationToken cancellationToken)
    {
        var name = (await users.FindByIdAsync(driverId, cancellationToken))?.FullName;
        var vehicle = await vehicles.FindForDriverAsync(driverId, cancellationToken)
            ?? throw new AppException(AppErrorCode.Conflict, "Şoförün aracı bulunamadı.");
        var (average, count) = ScoreOf(summary);
        var (requestId, status, direction) = StateOf(request);
        return new CandidateView(driverId, name ?? "Şoför", vehicle.TrailerType, vehicle.CapacityTons, average, count, requestId, status, direction);
    }

    private static (double? Average, int Count) ScoreOf(RatingSummary? summary) =>
        summary is null ? (null, 0) : (summary.Average, summary.Count);

    private static (Guid? Id, JobRequestStatus? Status, JobRequestDirection? Direction) StateOf(JobRequest? request) =>
        request is null ? (null, null, null) : (request.Id, request.Status, request.Direction);
}
