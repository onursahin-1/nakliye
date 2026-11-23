using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Application.Market;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Matching;

/// <summary>
/// UC-04 şoför tarafı: ilan detayında "İşi al" (adım 1–2), taleplerini görme ve geri çekme.
/// Talep yalnızca aracına, belgelerine ve tercihlerine uyan ilana gönderilebilir (FR-08).
/// </summary>
public sealed class JobRequestService(
    IUserRepository users,
    IVehicleRepository vehicles,
    IDocumentRepository documents,
    ICompanyRepository companies,
    IListingRepository listings,
    IJobRequestRepository requests,
    IJobRepository jobs,
    PricingSettings pricing,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    public async Task<MyRequestView> RequestAsync(Guid driverId, Guid listingId, CancellationToken cancellationToken)
    {
        await LoadDriverAsync(driverId, requireActive: true, cancellationToken);
        var now = clock.UtcNow;
        var listing = await listings.FindAsync(listingId, cancellationToken);
        if (listing is null || listing.Status != ListingStatus.Published || listing.PickupTo <= now
            || !await MarketService.ShipperIsActiveAsync(users, listing.ShipperId, cancellationToken))
        {
            throw new AppException(AppErrorCode.NotFound, "Bu ilan artık yayında değil.");
        }

        await EnsureFitsAsync(driverId, listing, now, cancellationToken);
        var mine = await requests.ListForDriverAsync(driverId, cancellationToken);
        RequestExpiry.Apply(mine, now);
        await EnsureFreeAsync(driverId, listing, cancellationToken);
        var request = Open(mine, listing, driverId, now);
        notifier.RequestReceived(listing);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        var names = await CompanyNamesAsync([listing.ShipperId], cancellationToken);
        return ToView(request, listing, names, null);
    }

    /// <summary>Şoförün talepleri, en yenisi önce. Süresi geçenler burada düşürülür.</summary>
    public async Task<IReadOnlyList<MyRequestView>> ListMineAsync(Guid driverId, CancellationToken cancellationToken)
    {
        await LoadDriverAsync(driverId, requireActive: false, cancellationToken);
        var mine = await requests.ListForDriverAsync(driverId, cancellationToken);
        if (RequestExpiry.Apply(mine, clock.UtcNow))
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var byId = (await listings.ListByIdsAsync(mine.Select(r => r.ListingId).Distinct().ToList(), cancellationToken))
            .ToDictionary(listing => listing.Id);
        var names = await CompanyNamesAsync(byId.Values.Select(listing => listing.ShipperId), cancellationToken);
        var jobIds = (await jobs.ListForUserAsync(driverId, cancellationToken))
            .Where(job => job.DriverId == driverId)
            .ToDictionary(job => job.ListingId, job => job.Id);

        return mine
            .Where(request => byId.ContainsKey(request.ListingId))
            .Select(request => ToView(request, byId[request.ListingId], names, jobIds.TryGetValue(request.ListingId, out var jobId) ? (Guid?)jobId : null))
            .ToList();
    }

    /// <summary>İşveren onaylamadan önce talep geri çekilebilir. Zaten kapanmış talepte bir şey yapmaz.</summary>
    public async Task WithdrawAsync(Guid driverId, Guid requestId, CancellationToken cancellationToken)
    {
        var request = await requests.FindAsync(requestId, cancellationToken);
        if (request is null || request.DriverId != driverId)
        {
            throw new AppException(AppErrorCode.NotFound, "Talep bulunamadı.");
        }

        var now = clock.UtcNow;
        if (request.IsOverdue(now))
        {
            request.Expire(now);
        }
        else if (request.Status == JobRequestStatus.Pending)
        {
            request.Withdraw();
        }
        else if (request.Status is not (JobRequestStatus.Withdrawn or JobRequestStatus.Expired))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu talep sonuçlandığı için geri çekilemez.");
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private async Task LoadDriverAsync(Guid driverId, bool requireActive, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(driverId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        if (user.Role != UserRole.Driver)
        {
            throw new AppException(AppErrorCode.Forbidden, "İş talebini yalnızca şoförler gönderir.");
        }

        if (requireActive && user.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Belgelerin onaylanınca iş alabilirsin.");
        }
    }

    /// <summary>FR-08: aracı, belgesi veya tercihleri uymayan ilana talep gönderilemez.</summary>
    private async Task EnsureFitsAsync(Guid driverId, Listing listing, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var fit = await DriverFitReader.ReadAsync(users, vehicles, documents, now, driverId, cancellationToken)
            ?? throw new AppException(AppErrorCode.Validation, "İş almadan önce aracını ve yük tercihlerini kaydet.");
        if (ListingFit.Unmet(listing, fit).Count != 0)
        {
            throw new AppException(AppErrorCode.Validation, "Bu ilan aracına, belgelerine veya tercihlerine uymuyor.");
        }
    }

    /// <summary>UC-04 2a: şoförün aynı zaman aralığında başka bir işi varsa talep kabul edilmez.</summary>
    private async Task EnsureFreeAsync(Guid driverId, Listing listing, CancellationToken cancellationToken)
    {
        if (await jobs.DriverIsBusyAsync(driverId, listing.PickupFrom, listing.DeliveryTo, cancellationToken))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu tarihlerde başka bir işin var.");
        }
    }

    /// <summary>Yeni talep açar ya da süresi dolmuş / geri çekilmiş talebi yeniden gönderir.</summary>
    private JobRequest Open(IReadOnlyList<JobRequest> mine, Listing listing, Guid driverId, DateTimeOffset now)
    {
        var existing = mine.FirstOrDefault(request => request.ListingId == listing.Id);
        if (existing?.Status == JobRequestStatus.Pending)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu ilana zaten talep gönderdin.");
        }

        if (existing is not null && existing.Status is not (JobRequestStatus.Expired or JobRequestStatus.Withdrawn or JobRequestStatus.Superseded))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu ilan için talebin daha önce sonuçlandı.");
        }

        // İşverenden gelen teklifler (UC-10) şoförün kendi talep sınırına sayılmaz.
        if (mine.Count(request => request.Direction == JobRequestDirection.DriverRequest && request.IsOpen(now)) >= JobRequest.MaxPendingPerDriver)
        {
            throw new AppException(
                AppErrorCode.Conflict,
                $"Aynı anda en fazla {JobRequest.MaxPendingPerDriver} talebin bekleyebilir. Önce birini geri çek.");
        }

        if (existing is not null)
        {
            existing.Reopen(now, listing.PickupTo);
            return existing;
        }

        var created = JobRequest.Create(listing.Id, driverId, JobRequestDirection.DriverRequest, now, listing.PickupTo);
        requests.Add(created);
        return created;
    }

    private async Task<IReadOnlyDictionary<Guid, string>> CompanyNamesAsync(IEnumerable<Guid> shipperIds, CancellationToken cancellationToken)
    {
        var list = await companies.ListAsync(shipperIds.Distinct().ToList(), cancellationToken);
        return list.ToDictionary(company => company.UserId, company => company.Name);
    }

    private MyRequestView ToView(JobRequest request, Listing listing, IReadOnlyDictionary<Guid, string> names, Guid? jobId) =>
        new(
            request.Id,
            listing.Id,
            request.Status,
            request.CreatedAt,
            request.ExpiresAt,
            MatchingViews.Route(listing),
            listing.CargoType,
            listing.WeightTons,
            FreightPricing.Split(listing.Freight, pricing.PlatformFeeRate).DriverPayout,
            names.TryGetValue(listing.ShipperId, out var name) ? name : string.Empty,
            jobId,
            request.Direction);
}
