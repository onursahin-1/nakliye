using Microsoft.EntityFrameworkCore;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Market;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;
using Npgsql;

namespace Nakliye.Infrastructure.Persistence;

internal sealed class UserRepository(AppDbContext db) : IUserRepository
{
    public Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken) =>
        db.Users.SingleOrDefaultAsync(user => user.Phone == phone, cancellationToken);

    public Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken) =>
        db.Users.SingleOrDefaultAsync(user => user.Id == id, cancellationToken);

    public async Task<IReadOnlyList<User>> ListUnderReviewAsync(CancellationToken cancellationToken) =>
        await db.Users
            .Where(user => user.Status == UserStatus.PendingApproval && user.SubmittedAt != null && user.Role != UserRole.Admin)
            .OrderBy(user => user.SubmittedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<User>> ListActiveWithPendingDocumentsAsync(CancellationToken cancellationToken) =>
        await db.Users
            .Where(user => user.Status == UserStatus.Active
                && user.Role != UserRole.Admin
                && db.Documents.Any(document => document.UserId == user.Id && document.Status == DocumentStatus.Pending))
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        await db.Users.Where(user => ids.Contains(user.Id)).ToListAsync(cancellationToken);

    public void Add(User user) => db.Users.Add(user);

    public void AddDriverProfile(DriverProfile profile) => db.DriverProfiles.Add(profile);

    public Task<DriverProfile?> FindDriverProfileAsync(Guid driverId, CancellationToken cancellationToken) =>
        db.DriverProfiles.SingleOrDefaultAsync(profile => profile.UserId == driverId, cancellationToken);
}

internal sealed class OtpChallengeRepository(AppDbContext db) : IOtpChallengeRepository
{
    public Task<OtpChallenge?> FindLatestAsync(string phone, CancellationToken cancellationToken) =>
        db.OtpChallenges
            .Where(otp => otp.Phone == phone)
            .OrderByDescending(otp => otp.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public void Add(OtpChallenge challenge) => db.OtpChallenges.Add(challenge);
}

internal sealed class RefreshTokenRepository(AppDbContext db) : IRefreshTokenRepository
{
    public Task<RefreshToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken) =>
        db.RefreshTokens.SingleOrDefaultAsync(token => token.TokenHash == tokenHash, cancellationToken);

    public async Task<IReadOnlyList<RefreshToken>> FindActiveForUserAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        await db.RefreshTokens
            .Where(token => token.UserId == userId && token.RevokedAt == null && token.ExpiresAt > now)
            .ToListAsync(cancellationToken);

    public void Add(RefreshToken token) => db.RefreshTokens.Add(token);
}

internal sealed class UnitOfWork(AppDbContext db) : IUnitOfWork
{
    private const string UniqueViolation = "23505";

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            // Aynı kayıt iki istekte aynı anda değiştirildi (ör. aynı koda eşzamanlı deneme).
            throw new AppException(AppErrorCode.Conflict, "İşlem başka bir istekle çakıştı. Tekrar dene.", null, ex);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: UniqueViolation })
        {
            throw new AppException(AppErrorCode.Conflict, "Bu kayıt zaten var.", null, ex);
        }
    }

    public async Task ExecuteInTransactionAsync(Func<CancellationToken, Task> work, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(work);
        if (db.Database.CurrentTransaction is not null)
        {
            // Dıştaki işlemin parçası olur; kayıt ya da geri alma orada yapılır.
            await work(cancellationToken);
            return;
        }

        // Hata olursa işlem commit edilmeden kapanır ve PostgreSQL bütün kayıtları geri alır.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await work(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}

internal sealed class DocumentRepository(AppDbContext db) : IDocumentRepository
{
    public async Task<IReadOnlyList<Document>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Documents.Where(document => document.UserId == userId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Document>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.Documents.Where(document => userIds.Contains(document.UserId)).ToListAsync(cancellationToken);

    public Task<Document?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Documents.SingleOrDefaultAsync(document => document.Id == id, cancellationToken);

    public void Add(Document document) => db.Documents.Add(document);

    public void Remove(Document document) => db.Documents.Remove(document);
}

internal sealed class CompanyRepository(AppDbContext db) : ICompanyRepository
{
    public Task<Company?> FindAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Companies.SingleOrDefaultAsync(company => company.UserId == userId, cancellationToken);

    public async Task<IReadOnlyList<Company>> ListAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.Companies.Where(company => userIds.Contains(company.UserId)).ToListAsync(cancellationToken);

    public Task<bool> IsTaxNumberTakenAsync(string taxNumber, Guid exceptUserId, CancellationToken cancellationToken) =>
        db.Companies.AnyAsync(company => company.TaxNumber == taxNumber && company.UserId != exceptUserId, cancellationToken);

    public void Add(Company company) => db.Companies.Add(company);
}

internal sealed class DocumentReviewRepository(AppDbContext db) : IDocumentReviewRepository
{
    public async Task<IReadOnlyList<DocumentReview>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.DocumentReviews
            .Where(review => review.UserId == userId)
            .OrderBy(review => review.ReviewedAt)
            .ThenBy(review => review.DocumentType)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> ListReviewedUserIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.DocumentReviews
            .Where(review => userIds.Contains(review.UserId))
            .Select(review => review.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

    public void Add(DocumentReview review) => db.DocumentReviews.Add(review);
}

internal sealed class VehicleRepository(AppDbContext db) : IVehicleRepository
{
    public async Task<IReadOnlyList<Guid>> ListActiveDriverIdsWithTrailerAsync(TrailerType trailer, CancellationToken cancellationToken) =>
        await (from vehicle in db.Vehicles
               join user in db.Users on vehicle.DriverId equals user.Id
               where vehicle.TrailerType == trailer && user.Status == UserStatus.Active && user.Role == UserRole.Driver
               select vehicle.DriverId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Vehicle>> ListForDriversAsync(IReadOnlyCollection<Guid> driverIds, CancellationToken cancellationToken) =>
        await db.Vehicles.Where(vehicle => driverIds.Contains(vehicle.DriverId)).ToListAsync(cancellationToken);

    public Task<Vehicle?> FindForDriverAsync(Guid driverId, CancellationToken cancellationToken) =>
        db.Vehicles.SingleOrDefaultAsync(vehicle => vehicle.DriverId == driverId, cancellationToken);

    public Task<bool> IsPlateTakenAsync(string plate, Guid exceptDriverId, CancellationToken cancellationToken) =>
        db.Vehicles.AnyAsync(vehicle => vehicle.Plate == plate && vehicle.DriverId != exceptDriverId, cancellationToken);

    public void Add(Vehicle vehicle) => db.Vehicles.Add(vehicle);

    public void Remove(Vehicle vehicle) => db.Vehicles.Remove(vehicle);
}

internal sealed class ListingRepository(AppDbContext db) : IListingRepository
{
    public void Add(Listing listing) => db.Listings.Add(listing);

    public async Task<IReadOnlyList<Listing>> ListByShipperAsync(Guid shipperId, CancellationToken cancellationToken) =>
        await db.Listings
            .Where(listing => listing.ShipperId == shipperId)
            .OrderByDescending(listing => listing.CreatedAt)
            .ToListAsync(cancellationToken);

    public Task<Listing?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Listings.SingleOrDefaultAsync(listing => listing.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Listing>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        await db.Listings.Where(listing => ids.Contains(listing.Id)).ToListAsync(cancellationToken);
}

internal sealed class JobRequestRepository(AppDbContext db) : IJobRequestRepository
{
    public async Task<IReadOnlyList<JobRequest>> ListOverdueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken) =>
        await db.JobRequests
            .Where(request => request.Status == JobRequestStatus.Pending && request.ExpiresAt < now)
            .OrderBy(request => request.ExpiresAt)
            .Take(limit)
            .ToListAsync(cancellationToken);

    public void Add(JobRequest request) => db.JobRequests.Add(request);

    public Task<JobRequest?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.JobRequests.SingleOrDefaultAsync(request => request.Id == id, cancellationToken);

    public Task<JobRequest?> FindAsync(Guid listingId, Guid driverId, CancellationToken cancellationToken) =>
        db.JobRequests.SingleOrDefaultAsync(request => request.ListingId == listingId && request.DriverId == driverId, cancellationToken);

    public async Task<IReadOnlyList<JobRequest>> ListForListingAsync(Guid listingId, CancellationToken cancellationToken) =>
        await db.JobRequests
            .Where(request => request.ListingId == listingId)
            .OrderBy(request => request.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<JobRequest>> ListForDriverAsync(Guid driverId, CancellationToken cancellationToken) =>
        await db.JobRequests
            .Where(request => request.DriverId == driverId)
            .OrderByDescending(request => request.CreatedAt)
            .ToListAsync(cancellationToken);
}

internal sealed class JobRepository(AppDbContext db) : IJobRepository
{
    public async Task<IReadOnlyList<Job>> ListReturnLoadCandidatesAsync(
        Point pickup,
        double radiusKm,
        DateTimeOffset pickupFrom,
        DateTimeOffset pickupTo,
        TimeSpan window,
        int limit,
        CancellationToken cancellationToken)
    {
        var meters = radiusKm * 1000;
        var latestDeliveryEnd = pickupFrom - window;
        return await db.Jobs
            .Join(db.Listings, job => job.ListingId, listing => listing.Id, (job, listing) => new { job, listing })
            .Where(row => BusyStatuses.Contains(row.job.Status)
                && row.listing.DeliveryPoint.IsWithinDistance(pickup, meters)
                && row.listing.DeliveryFrom <= pickupTo
                && row.listing.DeliveryTo >= latestDeliveryEnd)
            .OrderBy(row => row.listing.DeliveryPoint.Distance(pickup))
            .Select(row => row.job)
            .Take(limit)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Job>> ListAutoConfirmDueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken)
    {
        var dueBefore = now - Deadlines.DeliveryAutoConfirm;
        return await db.Jobs
            .Where(job => job.Status == JobStatus.Delivered && job.StatusChangedAt <= dueBefore)
            .OrderBy(job => job.StatusChangedAt)
            .Take(limit)
            .ToListAsync(cancellationToken);
    }

    /// <summary>Şoförün aracını meşgul eden durumlar; teslim edilmiş işte araç artık boştur.</summary>
    private static readonly JobStatus[] BusyStatuses = [JobStatus.Matched, JobStatus.Loaded, JobStatus.InTransit];

    public void Add(Job job) => db.Jobs.Add(job);

    public void AddEvent(JobStatusEvent statusEvent) => db.JobStatusEvents.Add(statusEvent);

    public void AddPayment(Payment payment) => db.Payments.Add(payment);

    public void AddDispute(Dispute dispute) => db.Disputes.Add(dispute);

    public Task<Dispute?> FindDisputeAsync(Guid jobId, CancellationToken cancellationToken) =>
        db.Disputes.SingleOrDefaultAsync(dispute => dispute.JobId == jobId, cancellationToken);

    public async Task<IReadOnlyList<Dispute>> ListOpenDisputesAsync(CancellationToken cancellationToken) =>
        await db.Disputes
            .Where(dispute => dispute.Status == DisputeStatus.Open)
            .OrderBy(dispute => dispute.OpenedAt)
            .ToListAsync(cancellationToken);

    public Task<Job?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Jobs.SingleOrDefaultAsync(job => job.Id == id, cancellationToken);

    public async Task<IReadOnlyList<JobStatusEvent>> ListEventsAsync(Guid jobId, CancellationToken cancellationToken) =>
        await db.JobStatusEvents
            .Where(item => item.JobId == jobId)
            .OrderBy(item => item.OccurredAt)
            .ToListAsync(cancellationToken);

    public Task<Payment?> FindPaymentAsync(Guid jobId, PaymentType type, CancellationToken cancellationToken) =>
        db.Payments
            .Where(payment => payment.JobId == jobId && payment.Type == type)
            .OrderBy(payment => payment.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<Job>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Jobs
            .Where(job => job.DriverId == userId || job.ShipperId == userId)
            .OrderByDescending(job => job.StatusChangedAt)
            .ToListAsync(cancellationToken);

    public Task<int> CountCompletedAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Jobs.CountAsync(job => job.Status == JobStatus.Completed && (job.DriverId == userId || job.ShipperId == userId), cancellationToken);

    public Task<bool> DriverIsBusyAsync(Guid driverId, DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken) =>
        (from job in db.Jobs
         join listing in db.Listings on job.ListingId equals listing.Id
         where job.DriverId == driverId
               && BusyStatuses.Contains(job.Status)
               && listing.PickupFrom < windowEnd
               && windowStart < listing.DeliveryTo
         select job.Id).AnyAsync(cancellationToken);

    /// <summary>
    /// PostgreSQL işlem kilidi (pg_advisory_xact_lock): işlem bitince kendiliğinden bırakılır. Anahtar şoför kimliğinden
    /// üretilir; iki şoförün anahtarı çakışırsa yalnızca birbirini kısa süre bekletirler, yanlış sonuç çıkmaz.
    /// </summary>
    public async Task LockDriverAsync(Guid driverId, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Şoför kilidi yalnızca bir veritabanı işlemi içinde alınır.");
        }

        var key = $"job-driver:{driverId:N}";
        await db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({key}, 0))", cancellationToken);
    }
}

internal sealed class RatingRepository(AppDbContext db) : IRatingRepository
{
    public void Add(Rating rating) => db.Ratings.Add(rating);

    public Task<Rating?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Ratings.SingleOrDefaultAsync(rating => rating.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Rating>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken) =>
        await db.Ratings
            .Where(rating => rating.JobId == jobId)
            .OrderBy(rating => rating.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Rating>> ListForRateeAsync(Guid rateeId, CancellationToken cancellationToken) =>
        await db.Ratings
            .Where(rating => rating.RateeId == rateeId)
            .OrderByDescending(rating => rating.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<RatingSummary>> SummarizeAsync(IReadOnlyCollection<Guid> rateeIds, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(rateeIds);
        if (rateeIds.Count == 0)
        {
            return [];
        }

        var rows = await db.Ratings
            .Where(rating => rateeIds.Contains(rating.RateeId))
            .GroupBy(rating => rating.RateeId)
            .Select(group => new { UserId = group.Key, Average = group.Average(rating => (double)rating.Overall), Count = group.Count() })
            .ToListAsync(cancellationToken);
        return rows.Select(row => new RatingSummary(row.UserId, Math.Round(row.Average, 1), row.Count)).ToList();
    }
}

internal sealed class MessageRepository(AppDbContext db) : IMessageRepository
{
    public void Add(Message message) => db.Messages.Add(message);

    public async Task<IReadOnlyList<Message>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken) =>
        await db.Messages
            .Where(message => message.JobId == jobId)
            .OrderBy(message => message.SentAt)
            .ToListAsync(cancellationToken);
}

internal sealed class NotificationRepository(AppDbContext db) : INotificationRepository
{
    public void Add(Notification notification) => db.Notifications.Add(notification);

    public Task<Notification?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Notifications.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Notification>> ListForUserAsync(Guid userId, int limit, CancellationToken cancellationToken) =>
        await db.Notifications
            .Where(item => item.UserId == userId)
            .OrderByDescending(item => item.CreatedAt)
            .Take(limit)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Notification>> ListUnreadAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Notifications.Where(item => item.UserId == userId && item.ReadAt == null).ToListAsync(cancellationToken);

    public Task<int> CountUnreadAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Notifications.CountAsync(item => item.UserId == userId && item.ReadAt == null, cancellationToken);

    public Task<bool> HasUnreadAsync(Guid userId, NotificationKind kind, Guid jobId, CancellationToken cancellationToken) =>
        db.Notifications.AnyAsync(
            item => item.UserId == userId && item.Kind == kind && item.JobId == jobId && item.ReadAt == null,
            cancellationToken);

    public async Task<IReadOnlyList<Notification>> ListUnpushedAsync(int limit, CancellationToken cancellationToken) =>
        await db.Notifications
            .Where(item => item.PushedAt == null)
            .OrderBy(item => item.CreatedAt)
            .Take(limit)
            .ToListAsync(cancellationToken);
}

internal sealed class PushDeviceRepository(AppDbContext db) : IPushDeviceRepository
{
    public Task<PushDevice?> FindByTokenAsync(string token, CancellationToken cancellationToken) =>
        db.PushDevices.SingleOrDefaultAsync(device => device.Token == token, cancellationToken);

    public async Task<IReadOnlyList<PushDevice>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.PushDevices.Where(device => userIds.Contains(device.UserId)).ToListAsync(cancellationToken);

    public void Add(PushDevice device) => db.PushDevices.Add(device);

    public void Remove(PushDevice device) => db.PushDevices.Remove(device);
}

/// <summary>UC-03: yarıçap sorguları geography üzerinde ST_DWithin ile, GiST indeksini kullanarak yapılır.</summary>
internal sealed class MarketQuery(AppDbContext db) : IMarketQuery
{
    public async Task<IReadOnlyList<MarketHit>> SearchAsync(MarketCriteria criteria, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(criteria);
        var origin = criteria.Origin;
        var meters = criteria.RadiusKm * 1000;
        // Askıya alınan ya da kapatılan işverenin ilanı pazarda görünmez (yanıt veremez; şoför boşuna talep gönderir).
        var query = db.Listings.Where(listing =>
            listing.Status == ListingStatus.Published &&
            db.Users.Any(shipper => shipper.Id == listing.ShipperId && shipper.Status == UserStatus.Active) &&
            listing.PickupTo > criteria.Now &&
            listing.PickupTo >= criteria.From &&
            listing.PickupFrom <= criteria.Until &&
            listing.PickupPoint.IsWithinDistance(origin, meters));

        if (criteria.DestinationProvince is { } province)
        {
            query = query.Where(listing => listing.DeliveryProvince == province);
        }
        else if (criteria.Destination is { } destination && criteria.DestinationRadiusKm is { } radius)
        {
            var destinationMeters = radius * 1000;
            query = query.Where(listing => listing.DeliveryPoint.IsWithinDistance(destination, destinationMeters));
        }

        var rows = await query
            .Select(listing => new { Listing = listing, Meters = listing.PickupPoint.Distance(origin) })
            .OrderBy(row => row.Meters)
            .Take(criteria.Limit)
            .ToListAsync(cancellationToken);
        return rows.Select(row => new MarketHit(row.Listing, row.Meters / 1000)).ToList();
    }

    public async Task<IReadOnlyList<Listing>> ListOpenAsync(DateTimeOffset now, int skip, int take, CancellationToken cancellationToken) =>
        await db.Listings
            .AsNoTracking()
            .Where(listing =>
                listing.Status == ListingStatus.Published &&
                db.Users.Any(shipper => shipper.Id == listing.ShipperId && shipper.Status == UserStatus.Active) &&
                listing.PickupTo > now)
            .OrderBy(listing => listing.PickupFrom)
            .ThenBy(listing => listing.Id)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);
}

internal sealed class AccountRepository(AppDbContext db) : IAccountRepository
{
    private static readonly JobStatus[] ClosedJobs = [JobStatus.Completed, JobStatus.Cancelled];

    public async Task<UserPage> SearchAsync(UserSearch search, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(search);
        var query = Filter(
            from user in db.Users
            join company in db.Companies on user.Id equals company.UserId into companies
            from company in companies.DefaultIfEmpty()
            where user.Status != UserStatus.Deleted
            select new UserWithCompany { User = user, Company = company },
            search);

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(row => row.User.CreatedAt)
            .Skip((search.Page - 1) * search.PageSize)
            .Take(search.PageSize)
            .ToListAsync(cancellationToken);
        return new UserPage(rows.Select(row => new UserRow(row.User, row.Company?.Name, row.Company?.TaxNumber)).ToList(), total);
    }

    private static IQueryable<UserWithCompany> Filter(IQueryable<UserWithCompany> query, UserSearch search)
    {
        if (search.Role is { } role)
        {
            query = query.Where(row => row.User.Role == role);
        }

        if (search.Status is { } status)
        {
            query = query.Where(row => row.User.Status == status);
        }

        return search.Query is { } text ? Search(query, text) : query;
    }

    /// <summary>
    /// Ad ve firma unvanında harf duyarsız ve Türkçe harfleri katlayarak (H19: ı/İ/I → i, ş → s, ğ → g, ü → u,
    /// ö → o, ç → c); telefon ve VKN'de yalnızca rakamlarla arar.
    /// </summary>
    private static IQueryable<UserWithCompany> Search(IQueryable<UserWithCompany> query, string text)
    {
        var pattern = "%" + EscapeLike(SqlText.FoldTurkish(text)) + "%";
        var digitsOnly = string.Concat(text.Where(char.IsAsciiDigit));
        var digits = "%" + digitsOnly + "%";
        var hasDigits = digitsOnly.Length > 0;
        return query.Where(row =>
            EF.Functions.ILike(SqlText.Translate(row.User.FullName ?? string.Empty, SqlText.TurkishLetters, SqlText.AsciiLetters), pattern, "\\")
            || (row.Company != null && EF.Functions.ILike(SqlText.Translate(row.Company.Name, SqlText.TurkishLetters, SqlText.AsciiLetters), pattern, "\\"))
            || (hasDigits && (EF.Functions.Like(row.User.Phone, digits) || (row.Company != null && EF.Functions.Like(row.Company.TaxNumber, digits)))));
    }

    private sealed class UserWithCompany
    {
        public required User User { get; init; }

        public Company? Company { get; init; }
    }

    public Task<int> CountActiveAdminsAsync(CancellationToken cancellationToken) =>
        db.Users.CountAsync(user => user.Role == UserRole.Admin && user.Status == UserStatus.Active, cancellationToken);

    public Task<bool> HasOpenJobsAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Jobs.AnyAsync(job => (job.DriverId == userId || job.ShipperId == userId) && !ClosedJobs.Contains(job.Status), cancellationToken);

    public async Task<IReadOnlyList<string>> RemovePersonalDataAsync(User user, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);
        var documents = await db.Documents.Where(d => d.UserId == user.Id).ToListAsync(cancellationToken);
        var fileKeys = documents.SelectMany(d => d.Files.Select(f => f.FileKey)).ToList();
        db.Documents.RemoveRange(documents);
        db.Vehicles.RemoveRange(await db.Vehicles.Where(v => v.DriverId == user.Id).ToListAsync(cancellationToken));
        db.Companies.RemoveRange(await db.Companies.Where(c => c.UserId == user.Id).ToListAsync(cancellationToken));
        db.DriverProfiles.RemoveRange(await db.DriverProfiles.Where(p => p.UserId == user.Id).ToListAsync(cancellationToken));
        db.RefreshTokens.RemoveRange(await db.RefreshTokens.Where(t => t.UserId == user.Id).ToListAsync(cancellationToken));
        db.PushDevices.RemoveRange(await db.PushDevices.Where(d => d.UserId == user.Id).ToListAsync(cancellationToken));
        db.Notifications.RemoveRange(await db.Notifications.Where(n => n.UserId == user.Id).ToListAsync(cancellationToken));
        db.OtpChallenges.RemoveRange(await db.OtpChallenges.Where(o => o.Phone == user.Phone).ToListAsync(cancellationToken));
        db.JobRequests.RemoveRange(await db.JobRequests
            .Where(r => r.DriverId == user.Id && r.Status == JobRequestStatus.Pending)
            .ToListAsync(cancellationToken));

        var published = await db.Listings.Where(l => l.ShipperId == user.Id && l.Status == ListingStatus.Published).ToListAsync(cancellationToken);
        foreach (var listing in published)
        {
            listing.Cancel();
        }

        // İptal edilen ilanlardaki bekleyen talepler de kapanır; yoksa şoförün eşzamanlı talep hakkını boşuna işgal eder.
        var listingIds = published.Select(listing => listing.Id).ToList();
        foreach (var request in await db.JobRequests
            .Where(r => listingIds.Contains(r.ListingId) && r.Status == JobRequestStatus.Pending)
            .ToListAsync(cancellationToken))
        {
            request.CloseForCancelledListing();
        }

        return fileKeys;
    }

    public async Task<IReadOnlyDictionary<Guid, UserActivity>> ActivityAsync(IReadOnlyCollection<User> users, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(users);
        var list = users.DistinctBy(user => user.Id).ToList();
        if (list.Count == 0)
        {
            return new Dictionary<Guid, UserActivity>();
        }

        var ids = list.Select(user => user.Id).ToList();

        // Girişte açılan oturum: yenilemede (rotasyon) eski token, yenisinin açıldığı anda iptal edilir. Aynı anda iptal
        // edilmiş bir token'ı olmayan oturum girişle açılmıştır. Reddedilen girişler (askıdaki hesap, yanlış uygulama)
        // oturum açmadığı için sayılmaz.
        var logins = await db.RefreshTokens
            .Where(token => ids.Contains(token.UserId)
                && !db.RefreshTokens.Any(rotated => rotated.UserId == token.UserId && rotated.RevokedAt == token.CreatedAt))
            .GroupBy(token => token.UserId)
            .Select(group => new { UserId = group.Key, Last = group.Max(token => token.CreatedAt) })
            .ToListAsync(cancellationToken);
        var held = await Escrow.HeldJobs(db)
            .Where(job => ids.Contains(job.ShipperId) || ids.Contains(job.DriverId))
            .ToListAsync(cancellationToken);

        var lastLogin = logins.ToDictionary(row => row.UserId, row => (DateTimeOffset?)row.Last);
        return list.ToDictionary(
            user => user.Id,
            user => new UserActivity(
                lastLogin.GetValueOrDefault(user.Id),
                held.Where(job => job.ShipperId == user.Id || job.DriverId == user.Id).Sum(job => job.Amount)));
    }

    public async Task RevokeSessionsAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var active = await db.RefreshTokens
            .Where(token => token.UserId == userId && token.RevokedAt == null && token.ExpiresAt > now)
            .ToListAsync(cancellationToken);
        foreach (var token in active)
        {
            token.Revoke(now);
        }

        // Askıya alınan hesabın telefonlarına bildirim gitmez; yeniden girişte uygulama token'ı yeniden kaydeder.
        db.PushDevices.RemoveRange(await db.PushDevices.Where(device => device.UserId == userId).ToListAsync(cancellationToken));
    }

    public async Task<IReadOnlyList<AccountEvent>> ListEventsAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.AccountEvents.Where(e => e.UserId == userId).OrderBy(e => e.OccurredAt).ToListAsync(cancellationToken);

    public void AddEvent(AccountEvent accountEvent) => db.AccountEvents.Add(accountEvent);

    /// <summary>Arama metnindeki % ve _ karakterleri joker sayılmasın.</summary>
    private static string EscapeLike(string text) =>
        text.Replace("\\", "\\\\", StringComparison.Ordinal).Replace("%", "\\%", StringComparison.Ordinal).Replace("_", "\\_", StringComparison.Ordinal);
}
