using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Ratings;

/// <summary>
/// UC-06: tamamlanan iş için iki taraf birbirini puanlar (FR-13). Her taraf bir işe bir kez ve iş tamamlandıktan
/// sonraki 7 gün içinde puan verir (FR-14, NFR-04). Yorumlar karşı tarafın profilinde yayınlanır; yönetici uygunsuz
/// yorumu gizleyebilir, puan ortalamada kalır (5a).
/// </summary>
public sealed class RatingService(
    IUserRepository users,
    ICompanyRepository companies,
    IJobRepository jobs,
    IRatingRepository ratings,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Profilde gösterilen en fazla yorum sayısı.</summary>
    public const int ProfileCommentLimit = 20;

    private const string ClosedAccount = "Kapatılmış hesap";

    /// <summary>İşin puanlama durumu; yalnızca işin tarafları görür (R2).</summary>
    public async Task<JobRatingView> GetForJobAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        var list = await ratings.ListForJobAsync(job.Id, cancellationToken);
        return ViewOf(job, userId, list, clock.UtcNow);
    }

    /// <summary>Adım 2–5: puanı kaydeder. Aynı işe ikinci puan, süresi dolmuş ya da tamamlanmamış iş reddedilir.</summary>
    public async Task<JobRatingView> GiveAsync(Guid userId, Guid jobId, RatingInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var job = await PartyJobAsync(userId, jobId, cancellationToken);
        var now = clock.UtcNow;
        var list = await ratings.ListForJobAsync(job.Id, cancellationToken);
        EnsureCanRate(job, userId, list, now);

        var rating = Create(job, userId, input, now);
        ratings.Add(rating);
        // İki istek aynı anda gelirse (iş, puanlayan) tekil indeksi ikincisini Conflict ile durdurur.
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return ViewOf(job, userId, [.. list, rating], now);
    }

    /// <summary>Kullanıcının profilindeki puan özeti ve son yorumlar. Telefon numarası gösterilmez (NFR-03).</summary>
    public async Task<RatingProfileView> GetProfileAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(userId, cancellationToken);
        if (user is null || user.Role == UserRole.Admin)
        {
            throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        }

        var received = await ratings.ListForRateeAsync(user.Id, cancellationToken);
        return new RatingProfileView(
            user.Id,
            await DisplayNameAsync(user, cancellationToken),
            user.Role,
            AverageOf(received, rating => rating.Overall),
            received.Count,
            AverageOf(received, rating => rating.Timeliness),
            AverageOf(received, rating => rating.Communication),
            AverageOf(received, rating => rating.Reliability),
            CommentsOf(received),
            Enumerable.Range(1, 5).Select(stars => received.Count(rating => rating.Overall == stars)).ToList());
    }

    /// <summary>UC-06 5a: yönetici uygunsuz yorumu gizler; puan geçerli kalır.</summary>
    public async Task<AdminRatingView> HideCommentAsync(Guid ratingId, CancellationToken cancellationToken)
    {
        var rating = await FindRatingAsync(ratingId, cancellationToken);
        rating.HideComment();
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await AdminViewOfAsync(rating, cancellationToken);
    }

    /// <summary>Yanlışlıkla gizlenen yorum yeniden profilde görünür.</summary>
    public async Task<AdminRatingView> ShowCommentAsync(Guid ratingId, CancellationToken cancellationToken)
    {
        var rating = await FindRatingAsync(ratingId, cancellationToken);
        rating.ShowComment();
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await AdminViewOfAsync(rating, cancellationToken);
    }

    /// <summary>UC-06 5a: yöneticinin incelediği, kullanıcının aldığı puanlar (gizlenenler dahil), en yenisi önce.</summary>
    public async Task<IReadOnlyList<AdminRatingView>> ListForModerationAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(userId, cancellationToken);
        if (user is null || user.Role == UserRole.Admin)
        {
            throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        }

        var received = await ratings.ListForRateeAsync(user.Id, cancellationToken);
        var raters = (await users.ListByIdsAsync(received.Select(rating => rating.RaterId).Distinct().ToList(), cancellationToken))
            .ToDictionary(rater => rater.Id);
        var views = new List<AdminRatingView>(received.Count);
        foreach (var rating in received.OrderByDescending(item => item.CreatedAt))
        {
            var name = raters.TryGetValue(rating.RaterId, out var rater) ? await DisplayNameAsync(rater, cancellationToken) : ClosedAccount;
            views.Add(AdminViewOf(rating, name));
        }

        return views;
    }

    private async Task<Rating> FindRatingAsync(Guid ratingId, CancellationToken cancellationToken) =>
        await ratings.FindAsync(ratingId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Puan bulunamadı.");

    private async Task<AdminRatingView> AdminViewOfAsync(Rating rating, CancellationToken cancellationToken)
    {
        var rater = await users.FindByIdAsync(rating.RaterId, cancellationToken);
        return AdminViewOf(rating, rater is null ? ClosedAccount : await DisplayNameAsync(rater, cancellationToken));
    }

    private static AdminRatingView AdminViewOf(Rating rating, string raterName) =>
        new(
            rating.Id,
            rating.JobId,
            raterName,
            rating.Overall,
            rating.Timeliness,
            rating.Communication,
            rating.Reliability,
            rating.Comment,
            rating.IsCommentHidden,
            rating.CreatedAt);

    /// <summary>Puanlamanın kapanacağı an: iş tamamlandıktan 7 gün sonra (UC-06 1a).</summary>
    public static DateTimeOffset? DeadlineOf(Job job)
    {
        ArgumentNullException.ThrowIfNull(job);
        return job.Status == JobStatus.Completed ? job.StatusChangedAt + Deadlines.RatingWindow : null;
    }

    private static JobRatingView ViewOf(Job job, Guid userId, IReadOnlyList<Rating> list, DateTimeOffset now)
    {
        var deadline = DeadlineOf(job);
        var open = deadline is { } end && now <= end;
        var given = list.FirstOrDefault(rating => rating.RaterId == userId);
        var received = list.FirstOrDefault(rating => rating.RaterId != userId);

        // Karşı tarafın puanı, kullanıcı kendi puanını verince ya da süre dolunca görünür.
        var showReceived = given is not null || !open;
        return new JobRatingView(
            open && given is null,
            deadline,
            given is null ? null : RatingViewOf(given),
            showReceived && received is not null ? RatingViewOf(received) : null);
    }

    private static void EnsureCanRate(Job job, Guid userId, IReadOnlyList<Rating> list, DateTimeOffset now)
    {
        if (job.Status != JobStatus.Completed)
        {
            throw new AppException(AppErrorCode.Conflict, "Yalnızca tamamlanmış iş puanlanabilir.");
        }

        if (now > job.StatusChangedAt + Deadlines.RatingWindow)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu iş için puanlama süresi (7 gün) doldu.");
        }

        if (list.Any(rating => rating.RaterId == userId))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu işe zaten puan verdin.");
        }
    }

    private static Rating Create(Job job, Guid userId, RatingInput input, DateTimeOffset now)
    {
        try
        {
            var scores = new RatingScores(input.Overall, input.Timeliness, input.Communication, input.Reliability);
            return Rating.Give(job, userId, scores, input.Comment, now);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Validation, error.Message, innerException: error);
        }
    }

    private async Task<Job> PartyJobAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        return job is not null && (job.DriverId == userId || job.ShipperId == userId)
            ? job
            : throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
    }

    private async Task<string> DisplayNameAsync(User user, CancellationToken cancellationToken)
    {
        if (user.Role == UserRole.Shipper)
        {
            var company = await companies.FindAsync(user.Id, cancellationToken);
            return company?.Name ?? ClosedAccount;
        }

        return user.FullName ?? ClosedAccount;
    }

    private static RatingView RatingViewOf(Rating rating) =>
        new(
            rating.Id,
            rating.Overall,
            rating.Timeliness,
            rating.Communication,
            rating.Reliability,
            rating.IsCommentHidden ? null : rating.Comment,
            rating.CreatedAt);

    /// <summary>Tek ondalığa yuvarlanmış ortalama; puan yoksa boş.</summary>
    private static double? AverageOf(IReadOnlyList<Rating> list, Func<Rating, int> score) =>
        list.Count == 0 ? null : Math.Round(list.Average(score), 1);

    private static List<RatingCommentView> CommentsOf(IReadOnlyList<Rating> list) =>
        list
            .Where(rating => rating.Comment is not null && !rating.IsCommentHidden)
            .OrderByDescending(rating => rating.CreatedAt)
            .Take(ProfileCommentLimit)
            .Select(rating => new RatingCommentView(rating.Overall, rating.Comment!, rating.CreatedAt))
            .ToList();
}
