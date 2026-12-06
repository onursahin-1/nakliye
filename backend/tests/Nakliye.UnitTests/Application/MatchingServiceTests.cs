using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Disputes;
using Nakliye.Application.Matching;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;
using Nakliye.Domain.Common;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeJobRequestRepository : IJobRequestRepository
{
    public List<JobRequest> Items { get; } = [];

    public void Add(JobRequest request) => Items.Add(request);

    public Task<JobRequest?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(r => r.Id == id));

    public Task<JobRequest?> FindAsync(Guid listingId, Guid driverId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(r => r.ListingId == listingId && r.DriverId == driverId));

    public Task<IReadOnlyList<JobRequest>> ListForListingAsync(Guid listingId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<JobRequest>>(Items.Where(r => r.ListingId == listingId).OrderBy(r => r.CreatedAt).ToList());

    public Task<IReadOnlyList<JobRequest>> ListForDriverAsync(Guid driverId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<JobRequest>>(Items.Where(r => r.DriverId == driverId).OrderByDescending(r => r.CreatedAt).ToList());

    public Task<IReadOnlyList<JobRequest>> ListOverdueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<JobRequest>>(Items.Where(r => r.Status == JobRequestStatus.Pending && r.ExpiresAt < now).OrderBy(r => r.ExpiresAt).Take(limit).ToList());
}

internal sealed class FakeJobRepository(FakeListingRepository listings) : IJobRepository
{
    private static readonly JobStatus[] Busy = [JobStatus.Matched, JobStatus.Loaded, JobStatus.InTransit];

    public List<Job> Items { get; } = [];

    public List<JobStatusEvent> Events { get; } = [];

    public List<Payment> Payments { get; } = [];

    public void Add(Job job) => Items.Add(job);

    public void AddEvent(JobStatusEvent statusEvent) => Events.Add(statusEvent);

    public void AddPayment(Payment payment) => Payments.Add(payment);

    public List<Dispute> Disputes { get; } = [];

    public void AddDispute(Dispute dispute) => Disputes.Add(dispute);

    public Task<Dispute?> FindDisputeAsync(Guid jobId, CancellationToken cancellationToken) =>
        Task.FromResult(Disputes.SingleOrDefault(d => d.JobId == jobId));

    public Task<IReadOnlyList<Dispute>> ListOpenDisputesAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Dispute>>(Disputes.Where(d => d.Status == DisputeStatus.Open).OrderBy(d => d.OpenedAt).ToList());

    public Task<IReadOnlyList<JobStatusEvent>> ListEventsAsync(Guid jobId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<JobStatusEvent>>(Events.Where(e => e.JobId == jobId).OrderBy(e => e.OccurredAt).ToList());

    public Task<Payment?> FindPaymentAsync(Guid jobId, PaymentType type, CancellationToken cancellationToken) =>
        Task.FromResult(Payments.FirstOrDefault(p => p.JobId == jobId && p.Type == type));

    public Task<Job?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(j => j.Id == id));

    public Task<IReadOnlyList<Job>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Job>>(Items.Where(j => j.DriverId == userId || j.ShipperId == userId).ToList());

    public Task<IReadOnlyList<Job>> ListReturnLoadCandidatesAsync(
        Point pickup,
        double radiusKm,
        DateTimeOffset pickupFrom,
        DateTimeOffset pickupTo,
        TimeSpan window,
        int limit,
        CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Job>>(Items
            .Where(j => Busy.Contains(j.Status))
            .Select(j => (Job: j, Listing: listings.Items.Single(l => l.Id == j.ListingId)))
            .Where(x => Geo.StraightKm(x.Listing.DeliveryPoint, pickup) <= radiusKm
                && x.Listing.DeliveryFrom <= pickupTo
                && x.Listing.DeliveryTo >= pickupFrom - window)
            .Select(x => x.Job)
            .Take(limit)
            .ToList());

    public Task<IReadOnlyList<Job>> ListAutoConfirmDueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Job>>(Items.Where(j => j.IsAutoConfirmDue(now)).OrderBy(j => j.StatusChangedAt).Take(limit).ToList());

    public Task<int> CountCompletedAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Count(j => j.Status == JobStatus.Completed && (j.DriverId == userId || j.ShipperId == userId)));

    public Task<bool> DriverIsBusyAsync(Guid driverId, DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken) =>
        Task.FromResult(Items
            .Where(j => j.DriverId == driverId && Busy.Contains(j.Status))
            .Select(j => listings.Items.Single(l => l.Id == j.ListingId))
            .Any(l => l.PickupFrom < windowEnd && windowStart < l.DeliveryTo));

    /// <summary>Kilitlenen şoförler, sırasıyla (gerçek kilit entegrasyon testinde denenir).</summary>
    public List<Guid> LockedDrivers { get; } = [];

    public Task LockDriverAsync(Guid driverId, CancellationToken cancellationToken)
    {
        LockedDrivers.Add(driverId);
        return Task.CompletedTask;
    }
}

internal sealed class CapturingPaymentService : IPaymentService
{
    public List<(Guid JobId, decimal Amount)> Holds { get; } = [];

    public List<(string Reference, decimal Amount)> Refunds { get; } = [];

    public Task<string> HoldAsync(Guid jobId, decimal amount, CancellationToken cancellationToken)
    {
        Holds.Add((jobId, amount));
        return Task.FromResult($"HOLD-{jobId:N}");
    }

    public List<(string Reference, decimal Amount)> Releases { get; } = [];

    public Task ReleaseAsync(string holdReference, decimal driverPayout, CancellationToken cancellationToken)
    {
        Releases.Add((holdReference, driverPayout));
        return Task.CompletedTask;
    }

    public Task RefundAsync(string holdReference, decimal amount, CancellationToken cancellationToken)
    {
        Refunds.Add((holdReference, amount));
        return Task.CompletedTask;
    }
}

/// <summary>
/// İstenirse bir sonraki kayıtta veritabanının çakışmasını taklit eder (UC-04 5a: tekil indeks; NFR-04: iş satırının
/// xmin kilidi). <see cref="SucceedFirst"/> kadar kayıt önce başarıyla geçer. İşlem içindeki çağrılar sayılır.
/// </summary>
internal sealed class SwitchableUnitOfWork : IUnitOfWork
{
    public bool FailNext { get; set; }

    /// <summary><see cref="FailNext"/> açıkken çakışmadan önce başarıyla geçecek kayıt sayısı.</summary>
    public int SucceedFirst { get; set; }

    public int Transactions { get; private set; }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        if (!FailNext)
        {
            return Task.CompletedTask;
        }

        if (SucceedFirst > 0)
        {
            SucceedFirst--;
            return Task.CompletedTask;
        }

        FailNext = false;
        throw new AppException(AppErrorCode.Conflict, "Bu kayıt zaten var.");
    }

    public Task ExecuteInTransactionAsync(Func<CancellationToken, Task> work, CancellationToken cancellationToken)
    {
        Transactions++;
        return work(cancellationToken);
    }
}

internal sealed class MatchingTestContext
{
    public MatchingTestContext()
    {
        Driver = AddDriver("+905321112233", "Mehmet Demir");
        Shipper = AddShipper("+905329998877", "Kuzey Lojistik Ltd. Şti.");
        Jobs = new FakeJobRepository(Listings);
        Notifier = new Notifier(Notifications, Clock);
        Requests = new JobRequestService(Users, Vehicles, Documents, Companies, Listings, RequestRepository, Jobs, ListingTestContext.Pricing, Notifier, UnitOfWork, Clock);
        Matches = new MatchService(Users, Companies, Vehicles, Listings, RequestRepository, Jobs, Payments, ListingTestContext.Pricing, Notifier, UnitOfWork, Clock);
        JobQueries = new JobService(Users, Companies, Vehicles, Listings, Jobs, Payments, Notifier, UnitOfWork, Clock);
        Deliveries = new DeliveryService(Users, Companies, Vehicles, Listings, Jobs, Payments, Storage, Notifier, UnitOfWork, Clock);
        Disputes = new DisputeService(Users, Companies, Vehicles, Listings, Jobs, Payments, Storage, Notifier, UnitOfWork, Clock);
        Offers = new OfferService(Users, Vehicles, Documents, Listings, RequestRepository, Jobs, Ratings, Notifier, UnitOfWork, Clock);
    }

    public User Driver { get; }

    public User Shipper { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeVehicleRepository Vehicles { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeListingRepository Listings { get; } = new();

    public FakeJobRequestRepository RequestRepository { get; } = new();

    public FakeJobRepository Jobs { get; }

    public CapturingPaymentService Payments { get; } = new();

    public FakeNotificationRepository Notifications { get; } = new();

    public Notifier Notifier { get; }

    public SwitchableUnitOfWork UnitOfWork { get; } = new();

    public JobRequestService Requests { get; }

    public MatchService Matches { get; }

    public JobService JobQueries { get; }

    public DeliveryService Deliveries { get; }

    public DisputeService Disputes { get; }

    public OfferService Offers { get; }

    public FakeRatingRepository Ratings { get; } = new();

    public FakeFileStorage Storage { get; } = new();

    /// <summary>Onaylı şoför: tenteli dorse, 26 t; kuru gıda ve paletli yük; Marmara ve İç Anadolu; en fazla 1.000 km.</summary>
    public User AddDriver(string phone, string name, bool active = true, bool withPreferences = true)
    {
        var driver = User.Register(phone, UserRole.Driver, TestData.Now);
        driver.SetFullName(name);
        if (active)
        {
            driver.Activate();
        }

        Users.Add(driver);
        if (withPreferences)
        {
            Vehicles.Add(Vehicle.Register(driver.Id, $"16 MK {Users.Items.Count:000}", TrailerType.Curtainsider, 26m));
            var profile = DriverProfile.CreateFor(driver.Id);
            profile.UpdatePreferences(TrailerType.Curtainsider, [], TrailerCompatibility.CargoFor(TrailerType.Curtainsider), [Region.Marmara, Region.CentralAnatolia], 1000);
            Users.AddDriverProfile(profile);
        }

        return driver;
    }

    public User AddShipper(string phone, string company)
    {
        var shipper = User.Register(phone, UserRole.Shipper, TestData.Now);
        shipper.SetFullName("Elif Arslan");
        shipper.Activate();
        Users.Add(shipper);
        Companies.Add(Company.Create(shipper.Id, company, "1234567890"));
        return shipper;
    }

    /// <summary>Bursa → Ankara; <paramref name="daysLater"/> kadar ileri kaydırılabilir.</summary>
    public Listing Publish(User? shipper = null, int daysLater = 0, Func<ListingDraft, ListingDraft>? change = null)
    {
        var draft = TestData.Draft();
        draft = draft with
        {
            Pickup = draft.Pickup with { From = draft.Pickup.From.AddDays(daysLater), To = draft.Pickup.To.AddDays(daysLater) },
            Delivery = draft.Delivery with { From = draft.Delivery.From.AddDays(daysLater), To = draft.Delivery.To.AddDays(daysLater) },
        };
        var listing = Listing.Publish((shipper ?? Shipper).Id, (change ?? (d => d))(draft), TestData.Now);
        Listings.Add(listing);
        return listing;
    }

    public Task<MyRequestView> RequestAsync(Listing listing, User? driver = null) =>
        Requests.RequestAsync((driver ?? Driver).Id, listing.Id, CancellationToken.None);

    public Task<JobView> ApproveAsync(Listing listing, Guid requestId, User? shipper = null) =>
        Matches.ApproveAsync((shipper ?? Shipper).Id, listing.Id, requestId, CancellationToken.None);

    public JobRequest RequestOf(Guid id) => RequestRepository.Items.Single(r => r.Id == id);
}

/// <summary>UC-04 şoför tarafı: talep gönderme, geri çekme, taleplerim (TC-20 – TC-23).</summary>
public sealed class JobRequestServiceTests
{
    [Fact]
    public async Task Request_IsPending_ForTwoHours_WithPayoutAndCompany()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();

        var view = await context.RequestAsync(listing);

        Assert.Equal(JobRequestStatus.Pending, view.Status);
        Assert.Equal(TestData.Now.AddHours(2), view.ExpiresAt);
        Assert.Equal(17_945m, view.DriverPayout);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", view.CompanyName);
        Assert.Null(view.JobId);
        Assert.Single(context.RequestRepository.Items);
    }

    [Fact]
    public async Task Request_ExpiresWhenThePickupWindowEnds_IfThatIsSooner()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish(change: d => d with { Pickup = d.Pickup with { From = TestData.Now.AddMinutes(10), To = TestData.Now.AddHours(1) } });

        var view = await context.RequestAsync(listing);

        Assert.Equal(TestData.Now.AddHours(1), view.ExpiresAt);
    }

    [Fact]
    public async Task Request_IsRefused_WhenTheListingDoesNotFitTheDriver()
    {
        var context = new MatchingTestContext();
        var cold = context.Publish(change: d => d with { CargoType = CargoType.ColdChain, RequiredTrailer = TrailerType.Reefer });
        var noPreferences = context.AddDriver("+905321110000", "Ali Kaya", withPreferences: false);

        var notFitting = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(cold));
        var noProfile = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(context.Publish(), noPreferences));

        Assert.Equal(AppErrorCode.Validation, notFitting.Code);
        Assert.Equal(AppErrorCode.Validation, noProfile.Code);
        Assert.Empty(context.RequestRepository.Items);
    }

    [Fact]
    public async Task OnlyActiveDrivers_CanRequest()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var pending = context.AddDriver("+905321110001", "Ali Kaya", active: false);

        var fromPending = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(listing, pending));
        var fromShipper = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(listing, context.Shipper));

        Assert.Equal(AppErrorCode.Forbidden, fromPending.Code);
        Assert.Equal(AppErrorCode.Forbidden, fromShipper.Code);
    }

    [Fact]
    public async Task SecondRequest_IsConflict_ButAfterWithdrawingItCanBeSentAgain()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var first = await context.RequestAsync(listing);

        var again = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(listing));
        await context.Requests.WithdrawAsync(context.Driver.Id, first.Id, CancellationToken.None);
        context.Clock.Advance(TimeSpan.FromMinutes(5));
        var resent = await context.RequestAsync(listing);

        Assert.Equal(AppErrorCode.Conflict, again.Code);
        Assert.Equal(first.Id, resent.Id);
        Assert.Equal(JobRequestStatus.Pending, resent.Status);
        Assert.Equal(TestData.Now.AddMinutes(5).AddHours(2), resent.ExpiresAt);
    }

    [Fact]
    public async Task Request_IsRefused_WhenTheDriverHasAnOverlappingJob()
    {
        var context = new MatchingTestContext();
        var busy = context.Publish();
        context.Jobs.Add(Job.Match(busy.Id, context.Driver.Id, context.Shipper.Id, busy.Freight, 0.03m, TestData.Now));
        var sameDays = context.Publish(context.AddShipper("+905329990000", "Marmara Gıda A.Ş."));
        var nextWeek = context.Publish(daysLater: 7);

        var error = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(sameDays));
        var later = await context.RequestAsync(nextWeek);

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal(JobRequestStatus.Pending, later.Status);
    }

    [Fact]
    public async Task ADriver_CanHaveAtMostFivePendingRequests()
    {
        var context = new MatchingTestContext();
        for (var i = 0; i < JobRequest.MaxPendingPerDriver; i++)
        {
            await context.RequestAsync(context.Publish());
        }

        var sixth = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(context.Publish()));

        Assert.Equal(AppErrorCode.Conflict, sixth.Code);
        Assert.Equal(JobRequest.MaxPendingPerDriver, context.RequestRepository.Items.Count);
    }

    [Fact]
    public async Task MyRequests_ShowExpiry_AndTheJobAfterApproval()
    {
        var context = new MatchingTestContext();
        var approved = context.Publish();
        var ignored = context.Publish(context.AddShipper("+905329990001", "Gemlik Cam San."), daysLater: 3);
        var approvedRequest = await context.RequestAsync(approved);
        await context.RequestAsync(ignored);
        var job = await context.ApproveAsync(approved, approvedRequest.Id);
        context.Clock.Advance(TimeSpan.FromHours(3));

        var mine = await context.Requests.ListMineAsync(context.Driver.Id, CancellationToken.None);

        Assert.Equal(job.Id, mine.Single(r => r.ListingId == approved.Id).JobId);
        Assert.Equal(JobRequestStatus.Accepted, mine.Single(r => r.ListingId == approved.Id).Status);
        Assert.Equal(JobRequestStatus.Expired, mine.Single(r => r.ListingId == ignored.Id).Status);
    }

    [Fact]
    public async Task Withdraw_ByAnotherDriver_IsNotFound()
    {
        var context = new MatchingTestContext();
        var request = await context.RequestAsync(context.Publish());
        var other = context.AddDriver("+905321110002", "Ali Kaya");

        var error = await Assert.ThrowsAsync<AppException>(() => context.Requests.WithdrawAsync(other.Id, request.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, error.Code);
        Assert.Equal(JobRequestStatus.Pending, context.RequestOf(request.Id).Status);
    }
}

/// <summary>UC-04 işveren tarafı: talepleri görme, onay, ret (TC-03, TC-24 – TC-28).</summary>
public sealed class MatchServiceTests
{
    [Fact]
    public async Task Approve_CreatesJob_HoldsFreight_ClosesListing_AndRejectsOthers()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var other = context.AddDriver("+905321110003", "Hasan Yıldız");
        var chosen = await context.RequestAsync(listing);
        var rejected = await context.RequestAsync(listing, other);

        var job = await context.ApproveAsync(listing, chosen.Id);

        Assert.Equal(JobStatus.Matched, job.Status);
        Assert.Equal(18_500m, job.Freight);
        Assert.Equal(555m, job.PlatformFee);
        Assert.Equal(17_945m, job.DriverPayout);
        Assert.Equal(ListingStatus.Matched, listing.Status);
        Assert.Equal(JobRequestStatus.Accepted, context.RequestOf(chosen.Id).Status);
        Assert.Equal(JobRequestStatus.Rejected, context.RequestOf(rejected.Id).Status);
        Assert.Equal((job.Id, 18_500m), Assert.Single(context.Payments.Holds));
        var payment = Assert.Single(context.Jobs.Payments);
        Assert.Equal(PaymentType.Hold, payment.Type);
        Assert.Equal(JobStatus.Matched, Assert.Single(context.Jobs.Events).Status);
    }

    [Fact]
    public async Task Approve_OpensContactDetailsAndAddresses_ToBothSides()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);

        var job = await context.ApproveAsync(listing, request.Id);
        var seenByDriver = await context.JobQueries.GetAsync(context.Driver.Id, job.Id, CancellationToken.None);

        Assert.Equal(context.Driver.Phone, job.Driver.Phone);
        Assert.Equal("Mehmet Demir", job.Driver.Name);
        Assert.Equal(context.Shipper.Phone, seenByDriver.Shipper.Phone);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", seenByDriver.Shipper.Name);
        Assert.Equal("Elif Arslan", seenByDriver.Shipper.ContactName);
        Assert.Equal("Nilüfer OSB, Kayapa Cd. 12", seenByDriver.Pickup.Address);
        Assert.Equal(TrailerType.Curtainsider, seenByDriver.Vehicle!.Trailer);
    }

    [Fact]
    public async Task RequestsList_ShowsDriverAndVehicle_ButNotThePhone()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        await context.RequestAsync(listing);

        var list = await context.Matches.ListForListingAsync(context.Shipper.Id, listing.Id, CancellationToken.None);

        var item = Assert.Single(list);
        Assert.Equal("Mehmet Demir", item.DriverName);
        Assert.Equal(TrailerType.Curtainsider, item.Trailer);
        Assert.Equal(26m, item.CapacityTons);
        Assert.DoesNotContain(typeof(ListingRequestView).GetProperties(), p => p.Name.Contains("Phone", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Approve_AfterTwoHours_IsConflict_AndTheRequestExpires()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        context.Clock.Advance(TimeSpan.FromHours(2) + TimeSpan.FromMinutes(1));

        var error = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, request.Id));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal(JobRequestStatus.Expired, context.RequestOf(request.Id).Status);
        Assert.Equal(ListingStatus.Published, listing.Status);
        Assert.Empty(context.Jobs.Items);
    }

    [Fact]
    public async Task AnotherShipper_CannotSeeOrApproveTheRequests()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var stranger = context.AddShipper("+905329990002", "Başka Firma");

        var list = await Assert.ThrowsAsync<AppException>(() => context.Matches.ListForListingAsync(stranger.Id, listing.Id, CancellationToken.None));
        var approve = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, request.Id, stranger));
        var asDriver = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, request.Id, context.Driver));

        Assert.Equal(AppErrorCode.NotFound, list.Code);
        Assert.Equal(AppErrorCode.NotFound, approve.Code);
        Assert.Equal(AppErrorCode.Forbidden, asDriver.Code);
        Assert.Empty(context.Jobs.Items);
    }

    [Fact]
    public async Task Approve_WithdrawsTheDriversOtherOverlappingRequests()
    {
        var context = new MatchingTestContext();
        var approved = context.Publish();
        var sameDays = context.Publish(context.AddShipper("+905329990003", "Marmara Gıda A.Ş."));
        var nextWeek = context.Publish(context.AddShipper("+905329990004", "Gemlik Cam San."), daysLater: 7);
        var first = await context.RequestAsync(approved);
        var overlapping = await context.RequestAsync(sameDays);
        var later = await context.RequestAsync(nextWeek);

        await context.ApproveAsync(approved, first.Id);

        Assert.Equal(JobRequestStatus.Withdrawn, context.RequestOf(overlapping.Id).Status);
        Assert.Equal(JobRequestStatus.Pending, context.RequestOf(later.Id).Status);
    }

    [Fact]
    public async Task ApprovingASecondRequest_OnAMatchedListing_IsConflict()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var first = await context.RequestAsync(listing);
        var second = await context.RequestAsync(listing, context.AddDriver("+905321110004", "Hasan Yıldız"));
        await context.ApproveAsync(listing, first.Id);

        var error = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, second.Id));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Single(context.Jobs.Items);
    }

    [Fact]
    public async Task WhenTheDatabaseRefusesASecondMatch_NoMoneyIsHeld()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        context.UnitOfWork.FailNext = true;

        var error = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, request.Id));

        // İş önce kaydedilir; tekil indeks ikinci eşleşmeyi reddederse emanete hiç gidilmez.
        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal("Bu ilan az önce başka bir şoförle eşleşti.", error.Message);
        Assert.Empty(context.Payments.Holds);
        Assert.Empty(context.Payments.Refunds);
    }

    [Fact]
    public async Task Approve_LocksTheDriver_InsideOneTransaction()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);

        await context.ApproveAsync(listing, request.Id);

        Assert.Equal([context.Driver.Id], context.Jobs.LockedDrivers);
        Assert.Equal(1, context.UnitOfWork.Transactions);
    }

    [Fact]
    public async Task WhenTheHoldCannotBeRecorded_TheHoldIsRefunded()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        context.UnitOfWork.FailNext = true;
        context.UnitOfWork.SucceedFirst = 1;

        var error = await Assert.ThrowsAsync<AppException>(() => context.ApproveAsync(listing, request.Id));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        var hold = Assert.Single(context.Payments.Holds);
        var refund = Assert.Single(context.Payments.Refunds);
        Assert.Equal($"HOLD-{hold.JobId:N}", refund.Reference);
        Assert.Equal(18_500m, refund.Amount);
    }

    [Fact]
    public async Task Reject_ClosesTheRequest_AndItCannotBeSentAgain()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);

        await context.Matches.RejectAsync(context.Shipper.Id, listing.Id, request.Id, CancellationToken.None);
        var again = await Assert.ThrowsAsync<AppException>(() => context.RequestAsync(listing));

        Assert.Equal(JobRequestStatus.Rejected, context.RequestOf(request.Id).Status);
        Assert.Equal(AppErrorCode.Conflict, again.Code);
    }

    [Fact]
    public async Task OnlyTheTwoSides_CanSeeTheJob()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        var stranger = context.AddDriver("+905321110005", "Ali Kaya");

        var error = await Assert.ThrowsAsync<AppException>(() => context.JobQueries.GetAsync(stranger.Id, job.Id, CancellationToken.None));
        var shipperJobs = await context.JobQueries.ListMineAsync(context.Shipper.Id, CancellationToken.None);

        Assert.Equal(AppErrorCode.NotFound, error.Code);
        Assert.Equal(job.Id, Assert.Single(shipperJobs).Id);
    }
}
