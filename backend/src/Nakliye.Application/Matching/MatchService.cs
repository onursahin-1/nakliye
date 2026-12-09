using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Listings;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Matching;

/// <summary>
/// UC-04 işveren tarafı: ilana gelen talepleri görme (adım 3), şoförü onaylama (adım 4–6) ve reddetme.
/// UC-10 şoför tarafı: işverenin teklifini kabul etme (adım 6) ya da reddetme (6a).
/// Onayda iş oluşur, navlun emanete alınır, ilan diğer şoförlere kapanır ve diğer talepler reddedilir.
/// Aynı ilan için iki eşleşmeyi veritabanındaki tekil indeks engeller (5a, NFR-04).
/// </summary>
public sealed class MatchService(
    IUserRepository users,
    ICompanyRepository companies,
    IVehicleRepository vehicles,
    IListingRepository listings,
    IJobRequestRepository requests,
    IJobRepository jobs,
    IPaymentService payments,
    PricingSettings pricing,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    private const string MatchedElsewhereMessage = "Bu ilan az önce başka bir şoförle eşleşti.";

    private JobViewFactory Views => new(users, companies, vehicles, listings, jobs);

    /// <summary>İlana gelen talepler, en eskisi önce. Süresi geçenler burada düşürülür.</summary>
    public async Task<IReadOnlyList<ListingRequestView>> ListForListingAsync(Guid shipperId, Guid listingId, CancellationToken cancellationToken)
    {
        await LoadShipperAsync(shipperId, requireActive: false, cancellationToken);
        var listing = await OwnListingAsync(shipperId, listingId, cancellationToken);
        var list = (await requests.ListForListingAsync(listing.Id, cancellationToken)).ToList();
        if (RequestExpiry.Apply(list, clock.UtcNow))
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var driverIds = list.Select(request => request.DriverId).Distinct().ToList();
        var drivers = (await users.ListByIdsAsync(driverIds, cancellationToken)).ToDictionary(user => user.Id);
        var trucks = (await vehicles.ListForDriversAsync(driverIds, cancellationToken)).ToDictionary(vehicle => vehicle.DriverId);
        var views = new List<ListingRequestView>(list.Count);
        foreach (var request in list)
        {
            var vehicle = trucks.GetValueOrDefault(request.DriverId);
            var name = drivers.TryGetValue(request.DriverId, out var driver) ? driver.FullName : null;
            views.Add(new ListingRequestView(
                request.Id,
                request.DriverId,
                request.Status,
                request.CreatedAt,
                request.ExpiresAt,
                name ?? "Şoför",
                vehicle?.TrailerType,
                vehicle?.CapacityTons,
                request.Direction));
        }

        return views;
    }

    /// <summary>UC-04 adım 4–6: işveren şoförü onaylar; iş oluşur ve iki tarafın iletişim bilgisi açılır.</summary>
    public async Task<JobView> ApproveAsync(Guid shipperId, Guid listingId, Guid requestId, CancellationToken cancellationToken)
    {
        await LoadShipperAsync(shipperId, requireActive: true, cancellationToken);
        var now = clock.UtcNow;
        var listing = await OwnListingAsync(shipperId, listingId, cancellationToken);
        if (listing.Status != ListingStatus.Published)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu ilan artık eşleşmeye açık değil.");
        }

        var request = await PendingRequestAsync(listing, requestId, now, cancellationToken);
        if (request.Direction != JobRequestDirection.DriverRequest)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu bir teklif; şoförün kabul etmesi bekleniyor.");
        }

        return await CompleteMatchAsync(listing, request, shipperId, now, cancellationToken);
    }

    /// <summary>
    /// UC-10 adım 6: şoför teklifi kabul eder; akış UC-04'ün 5. adımından devam eder (iş, emanet, iletişim).
    /// 4a: aynı ilan için ilk kabul eden eşleşir; diğer teklifler geri çekilir.
    /// Kabul sunucuda tamamlanıp yanıt bağlantı koptuğu için telefona ulaşmazsa şoför yeniden basar; aynı şoförün zaten
    /// kabul ettiği teklif için ikinci kabul yeni iş açmaz, para hareket ettirmez ve aynı işi döndürür (H28).
    /// </summary>
    public async Task<JobView> AcceptOfferAsync(Guid driverId, Guid requestId, CancellationToken cancellationToken)
    {
        var alreadyAccepted = await AcceptedOfferJobAsync(driverId, requestId, cancellationToken);
        if (alreadyAccepted is not null)
        {
            return await Views.BuildAsync(alreadyAccepted, cancellationToken);
        }

        var now = clock.UtcNow;
        var (request, listing) = await OfferOfAsync(driverId, requestId, now, cancellationToken);
        if (listing.Status != ListingStatus.Published)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu ilan artık eşleşmeye açık değil.");
        }

        return await CompleteMatchAsync(listing, request, driverId, now, cancellationToken);
    }

    /// <summary>Şoförün daha önce kabul ettiği teklifin işi; teklif kabul edilmemişse ya da başkasınınsa null.</summary>
    private async Task<Job?> AcceptedOfferJobAsync(Guid driverId, Guid requestId, CancellationToken cancellationToken)
    {
        var request = await requests.FindAsync(requestId, cancellationToken);
        if (request is null
            || request.DriverId != driverId
            || request.Direction != JobRequestDirection.ShipperOffer
            || request.Status != JobRequestStatus.Accepted)
        {
            return null;
        }

        var driverJobs = await jobs.ListForUserAsync(driverId, cancellationToken);
        return driverJobs.FirstOrDefault(job => job.ListingId == request.ListingId && job.DriverId == driverId);
    }

    /// <summary>UC-10 6a: şoför teklifi reddeder; işveren ilan detayındaki listede görür.</summary>
    public async Task DeclineOfferAsync(Guid driverId, Guid requestId, CancellationToken cancellationToken)
    {
        var (request, listing) = await OfferOfAsync(driverId, requestId, clock.UtcNow, cancellationToken);
        request.Reject();
        notifier.OfferDeclined(listing);
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Tek veritabanı işleminde: şoför kilitlenir (aynı şoförü aynı anda eşleştiren ikinci istek bekler, sonra ilkinin
    /// işini görüp düşer), iş kaydedilir (aynı ilana ikinci eşleşmeyi tekil indeks reddeder) ve ancak bundan sonra
    /// navlun emanete alınır. Böylece çakışan istek para hareket ettirmeden düşer.
    /// </summary>
    private async Task<JobView> CompleteMatchAsync(Listing listing, JobRequest request, Guid actorId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        Job? job = null;
        await unitOfWork.ExecuteInTransactionAsync(
            async token =>
            {
                await jobs.LockDriverAsync(request.DriverId, token);
                await EnsureDriverCanTakeAsync(request.DriverId, listing, token);
                job = Match(listing, request, actorId, now);
                await CloseOtherRequestsAsync(listing, request, token);
                notifier.Matched(job, listing, actorId);
                await SaveMatchAsync(token);
                await HoldFreightAsync(job, now, token);
            },
            cancellationToken);
        return await Views.BuildAsync(job!, cancellationToken);
    }

    private async Task HoldFreightAsync(Job job, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hold = await payments.HoldAsync(job.Id, job.Freight, cancellationToken);
        jobs.AddPayment(Payment.Record(job.Id, PaymentType.Hold, job.Freight, hold, now));
        await SaveOrRefundAsync(hold, job.Freight, cancellationToken);
    }

    /// <summary>Şoföre gelmiş, bekleyen teklif. Başkasının teklifi 404 (R2); süresi geçmiş teklif düşürülür (6a).</summary>
    private async Task<(JobRequest Request, Listing Listing)> OfferOfAsync(Guid driverId, Guid requestId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var request = await requests.FindAsync(requestId, cancellationToken);
        if (request is null || request.DriverId != driverId || request.Direction != JobRequestDirection.ShipperOffer)
        {
            throw new AppException(AppErrorCode.NotFound, "Teklif bulunamadı.");
        }

        var listing = await listings.FindAsync(request.ListingId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İlan bulunamadı.");
        if (request.IsOverdue(now))
        {
            request.Expire(now);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            throw new AppException(AppErrorCode.Conflict, "Teklifin süresi doldu.");
        }

        return request.Status == JobRequestStatus.Pending
            ? (request, listing)
            : throw new AppException(AppErrorCode.Conflict, "Bu teklif artık yanıtlanamaz.");
    }

    /// <summary>İşveren talebi reddeder. Süresi geçmiş talep yalnızca düşürülür.</summary>
    public async Task RejectAsync(Guid shipperId, Guid listingId, Guid requestId, CancellationToken cancellationToken)
    {
        await LoadShipperAsync(shipperId, requireActive: false, cancellationToken);
        var listing = await OwnListingAsync(shipperId, listingId, cancellationToken);
        var request = await RequestOfAsync(listing, requestId, cancellationToken);
        var now = clock.UtcNow;
        if (request.IsOverdue(now))
        {
            request.Expire(now);
        }
        else if (request.Status == JobRequestStatus.Pending)
        {
            request.Reject();
            notifier.RequestClosed(request, listing, matchedElsewhere: false);
        }
        else
        {
            throw new AppException(AppErrorCode.Conflict, "Bu talep artık yanıtlanamaz.");
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private async Task LoadShipperAsync(Guid shipperId, bool requireActive, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(shipperId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        if (user.Role != UserRole.Shipper)
        {
            throw new AppException(AppErrorCode.Forbidden, "Talepleri yalnızca ilanın işvereni yanıtlar.");
        }

        if (requireActive && user.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Hesabın aktif değil.");
        }
    }

    /// <summary>R2: başka işverenin ilanı "bulunamadı" döner; var olup olmadığı bile söylenmez.</summary>
    private async Task<Listing> OwnListingAsync(Guid shipperId, Guid listingId, CancellationToken cancellationToken)
    {
        var listing = await listings.FindAsync(listingId, cancellationToken);
        return listing is not null && listing.ShipperId == shipperId
            ? listing
            : throw new AppException(AppErrorCode.NotFound, "İlan bulunamadı.");
    }

    private async Task<JobRequest> RequestOfAsync(Listing listing, Guid requestId, CancellationToken cancellationToken)
    {
        var request = await requests.FindAsync(requestId, cancellationToken);
        return request is not null && request.ListingId == listing.Id
            ? request
            : throw new AppException(AppErrorCode.NotFound, "Talep bulunamadı.");
    }

    /// <summary>UC-04 4a: süresi geçmiş talep onaylanamaz; düşürülür ve işverene söylenir.</summary>
    private async Task<JobRequest> PendingRequestAsync(Listing listing, Guid requestId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var request = await RequestOfAsync(listing, requestId, cancellationToken);
        if (request.IsOverdue(now))
        {
            request.Expire(now);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            throw new AppException(AppErrorCode.Conflict, "Talebin süresi dolmuş; şoför yeniden talep gönderebilir.");
        }

        return request.Status == JobRequestStatus.Pending
            ? request
            : throw new AppException(AppErrorCode.Conflict, "Bu talep artık yanıtlanamaz.");
    }

    /// <summary>Talepten sonra şoförün hesabı kapanmış ya da aynı saatlere başka bir iş almış olabilir (2a).</summary>
    private async Task EnsureDriverCanTakeAsync(Guid driverId, Listing listing, CancellationToken cancellationToken)
    {
        var driver = await users.FindByIdAsync(driverId, cancellationToken);
        if (driver is null || driver.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu şoförün hesabı şu an iş alamıyor.");
        }

        if (await jobs.DriverIsBusyAsync(driverId, listing.PickupFrom, listing.DeliveryTo, cancellationToken))
        {
            throw new AppException(AppErrorCode.Conflict, "Şoför bu tarihlerde başka bir işle eşleşti.");
        }
    }

    /// <param name="actorId">Eşleşmeyi yapan: talebi onaylayan işveren ya da teklifi kabul eden şoför.</param>
    private Job Match(Listing listing, JobRequest request, Guid actorId, DateTimeOffset now)
    {
        request.Accept(now);
        listing.MarkMatched();
        var job = Job.Match(listing.Id, request.DriverId, listing.ShipperId, listing.Freight, pricing.PlatformFeeRate, now);
        jobs.Add(job);
        jobs.AddEvent(JobStatusEvent.Record(job, actorId));
        return job;
    }

    /// <summary>
    /// İlanın diğer bekleyen talepleri reddedilir (adım 5). Şoförün zamanı bu işle çakışan diğer talepleri
    /// geri çekilir; böylece iki işveren aynı şoförü aynı saatlere onaylayamaz.
    /// </summary>
    private async Task CloseOtherRequestsAsync(Listing listing, JobRequest accepted, CancellationToken cancellationToken)
    {
        foreach (var other in await requests.ListForListingAsync(listing.Id, cancellationToken))
        {
            if (other.Id != accepted.Id && other.Status == JobRequestStatus.Pending)
            {
                // Şoför talepleri reddedilir; diğer şoförlere giden teklifler geri çekilir (UC-10 4a).
                CloseOther(other);
                notifier.RequestClosed(other, listing, matchedElsewhere: true);
            }
        }

        var driverPending = (await requests.ListForDriverAsync(accepted.DriverId, cancellationToken))
            .Where(request => request.Id != accepted.Id && request.Status == JobRequestStatus.Pending)
            .ToList();
        var their = (await listings.ListByIdsAsync(driverPending.Select(request => request.ListingId).ToList(), cancellationToken))
            .ToDictionary(item => item.Id);
        foreach (var request in driverPending.Where(r => their.TryGetValue(r.ListingId, out var theirs) && theirs.OverlapsWith(listing)))
        {
            request.Withdraw();
        }
    }

    private static void CloseOther(JobRequest other)
    {
        if (other.Direction == JobRequestDirection.ShipperOffer)
        {
            other.Withdraw();
        }
        else
        {
            other.Reject();
        }
    }

    /// <summary>Aynı anda gelen ikinci onay veritabanında reddedilir (5a); bu adımda henüz para hareket etmemiştir.</summary>
    private async Task SaveMatchAsync(CancellationToken cancellationToken)
    {
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            throw new AppException(AppErrorCode.Conflict, MatchedElsewhereMessage, innerException: error);
        }
    }

    /// <summary>Emanet kaydı yazılamazsa işlem geri alınır; emanete alınan tutar da geri verilir.</summary>
    private async Task SaveOrRefundAsync(string hold, decimal amount, CancellationToken cancellationToken)
    {
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            await payments.RefundAsync(hold, amount, cancellationToken);
            throw new AppException(AppErrorCode.Conflict, MatchedElsewhereMessage, innerException: error);
        }
    }
}
