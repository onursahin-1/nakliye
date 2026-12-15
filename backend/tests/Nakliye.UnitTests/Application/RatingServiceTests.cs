using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeRatingRepository : IRatingRepository
{
    public List<Rating> Items { get; } = [];

    public void Add(Rating rating) => Items.Add(rating);

    public Task<Rating?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(r => r.Id == id));

    public Task<IReadOnlyList<Rating>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Rating>>(Items.Where(r => r.JobId == jobId).OrderBy(r => r.CreatedAt).ToList());

    public Task<IReadOnlyList<Rating>> ListForRateeAsync(Guid rateeId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Rating>>(Items.Where(r => r.RateeId == rateeId).OrderByDescending(r => r.CreatedAt).ToList());

    public Task<IReadOnlyList<RatingSummary>> SummarizeAsync(IReadOnlyCollection<Guid> rateeIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<RatingSummary>>(Items
            .Where(r => rateeIds.Contains(r.RateeId))
            .GroupBy(r => r.RateeId)
            .Select(g => new RatingSummary(g.Key, Math.Round(g.Average(r => r.Overall), 1), g.Count()))
            .ToList());
}

internal sealed class RatingTestContext
{
    public RatingTestContext()
    {
        Driver = User.Register("+905321112233", UserRole.Driver, TestData.Now);
        Driver.SetFullName("Mehmet Demir");
        Driver.Activate();
        Shipper = User.Register("+905329998877", UserRole.Shipper, TestData.Now);
        Shipper.SetFullName("Elif Arslan");
        Shipper.Activate();
        Users.Add(Driver);
        Users.Add(Shipper);
        Companies.Add(Company.Create(Shipper.Id, "Kuzey Lojistik Ltd. Şti.", "1234567890"));
        Jobs = new FakeJobRepository(new FakeListingRepository());
        Service = new RatingService(Users, Companies, Jobs, Ratings, UnitOfWork, Clock);
    }

    public User Driver { get; }

    public User Shipper { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeJobRepository Jobs { get; }

    public FakeRatingRepository Ratings { get; } = new();

    public SwitchableUnitOfWork UnitOfWork { get; } = new();

    public RatingService Service { get; }

    /// <summary>TestData.Now anında tamamlanmış iş.</summary>
    public Job Completed()
    {
        var job = TestData.CompletedJob(Driver.Id, Shipper.Id);
        Jobs.Add(job);
        return job;
    }

    public Job Delivered()
    {
        var job = TestData.DeliveredJob(Driver.Id, Shipper.Id);
        Jobs.Add(job);
        return job;
    }

    public static RatingInput Input(int overall = 5, string? comment = null) => new(overall, 4, 5, 4, comment);
}

/// <summary>UC-06 karşılıklı puanlama (FR-13, FR-14, NFR-04; TC-09).</summary>
public sealed class RatingServiceTests
{
    [Fact]
    public async Task BothSides_RateEachOther_AndTheProfileAverageIsUpdated()
    {
        var context = new RatingTestContext();
        var first = context.Completed();
        var second = context.Completed();

        await context.Service.GiveAsync(context.Driver.Id, first.Id, RatingTestContext.Input(5, "Ödeme aynı gün geldi."), CancellationToken.None);
        await context.Service.GiveAsync(context.Driver.Id, second.Id, RatingTestContext.Input(4), CancellationToken.None);
        var byShipper = await context.Service.GiveAsync(context.Shipper.Id, first.Id, RatingTestContext.Input(3, "Yarım saat geç geldi."), CancellationToken.None);
        var shipperProfile = await context.Service.GetProfileAsync(context.Shipper.Id, CancellationToken.None);
        var driverProfile = await context.Service.GetProfileAsync(context.Driver.Id, CancellationToken.None);

        Assert.Equal(3, byShipper.Given!.Overall);
        Assert.Equal(5, byShipper.Received!.Overall);
        Assert.False(byShipper.CanRate);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", shipperProfile.DisplayName);
        Assert.Equal(4.5, shipperProfile.Average);
        Assert.Equal(2, shipperProfile.Count);
        Assert.Equal(4.0, shipperProfile.Timeliness);
        Assert.Equal("Ödeme aynı gün geldi.", Assert.Single(shipperProfile.Comments).Comment);
        // Yorumsuz 4 yıldız da dağılımda sayılır.
        Assert.Equal([0, 0, 0, 1, 1], shipperProfile.Distribution);
        Assert.Equal("Mehmet Demir", driverProfile.DisplayName);
        Assert.Equal(3.0, driverProfile.Average);
        Assert.Equal(UserRole.Driver, driverProfile.Role);
    }

    /// <summary>TC-09: aynı işe ikinci puan verilemez.</summary>
    [Fact]
    public async Task SecondRatingForTheSameJob_IsConflict()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        await context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(5), CancellationToken.None);

        var error = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(1), CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal(5, Assert.Single(context.Ratings.Items).Overall);
    }

    /// <summary>İki istek aynı anda gelirse veritabanının tekil indeksi ikinciyi Conflict ile durdurur.</summary>
    [Fact]
    public async Task UniqueIndexViolation_SurfacesAsConflict()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        context.UnitOfWork.FailNext = true;

        var error = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
    }

    [Fact]
    public async Task UnfinishedJob_CannotBeRated()
    {
        var context = new RatingTestContext();
        var job = context.Delivered();

        var status = await context.Service.GetForJobAsync(context.Driver.Id, job.Id, CancellationToken.None);
        var error = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(), CancellationToken.None));

        Assert.False(status.CanRate);
        Assert.Null(status.Deadline);
        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Empty(context.Ratings.Items);
    }

    /// <summary>UC-06 1a: süre (7 gün) dolunca puanlama kapanır; sınır değer 7 gün ve 7 gün + 1 dakika.</summary>
    [Fact]
    public async Task RatingWindow_ClosesSevenDaysAfterCompletion()
    {
        var context = new RatingTestContext();
        var job = context.Completed();

        context.Clock.UtcNow = TestData.Now.AddDays(7);
        var lastMoment = await context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(), CancellationToken.None);
        context.Clock.Advance(TimeSpan.FromMinutes(1));
        var status = await context.Service.GetForJobAsync(context.Shipper.Id, job.Id, CancellationToken.None);
        var late = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Shipper.Id, job.Id, RatingTestContext.Input(), CancellationToken.None));

        Assert.NotNull(lastMoment.Given);
        Assert.Equal(TestData.Now.AddDays(7), status.Deadline);
        Assert.False(status.CanRate);
        Assert.NotNull(status.Received);
        Assert.Equal(AppErrorCode.Conflict, late.Code);
    }

    /// <summary>Misilleme puanını önlemek için karşı tarafın puanı, kullanıcı kendi puanını verene kadar gizlidir.</summary>
    [Fact]
    public async Task ReceivedRating_StaysHidden_UntilTheUserRates()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        await context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(2), CancellationToken.None);

        var before = await context.Service.GetForJobAsync(context.Shipper.Id, job.Id, CancellationToken.None);
        var after = await context.Service.GiveAsync(context.Shipper.Id, job.Id, RatingTestContext.Input(5), CancellationToken.None);

        Assert.True(before.CanRate);
        Assert.Null(before.Given);
        Assert.Null(before.Received);
        Assert.Equal(2, after.Received!.Overall);
    }

    /// <summary>R2: işin tarafı olmayan kullanıcı puan veremez ve puanlama durumunu göremez.</summary>
    [Fact]
    public async Task Stranger_CannotRateOrSeeTheJob()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        var stranger = User.Register("+905321119999", UserRole.Driver, TestData.Now);
        context.Users.Add(stranger);

        var give = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(stranger.Id, job.Id, RatingTestContext.Input(), CancellationToken.None));
        var read = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GetForJobAsync(stranger.Id, job.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, give.Code);
        Assert.Equal(AppErrorCode.NotFound, read.Code);
        Assert.Empty(context.Ratings.Items);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task ScoreOutsideOneToFive_IsValidationError(int overall)
    {
        var context = new RatingTestContext();
        var job = context.Completed();

        var error = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(overall), CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Empty(context.Ratings.Items);
    }

    [Fact]
    public async Task TooLongComment_IsValidationError_AndBlankCommentIsDropped()
    {
        var context = new RatingTestContext();
        var first = context.Completed();
        var second = context.Completed();

        var error = await Assert.ThrowsAsync<AppException>(() =>
            context.Service.GiveAsync(context.Driver.Id, first.Id, RatingTestContext.Input(comment: new string('a', 1001)), CancellationToken.None));
        var blank = await context.Service.GiveAsync(context.Driver.Id, second.Id, RatingTestContext.Input(comment: "   "), CancellationToken.None);

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Null(blank.Given!.Comment);
    }

    /// <summary>UC-06 5a: yönetici yorumu gizler; puan ortalamada kalır.</summary>
    [Fact]
    public async Task HiddenComment_LeavesTheProfile_ButTheScoreCounts()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        await context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(1, "Uygunsuz yorum"), CancellationToken.None);

        await context.Service.HideCommentAsync(context.Ratings.Items.Single().Id, CancellationToken.None);
        var profile = await context.Service.GetProfileAsync(context.Shipper.Id, CancellationToken.None);
        var missing = await Assert.ThrowsAsync<AppException>(() => context.Service.HideCommentAsync(Guid.NewGuid(), CancellationToken.None));

        Assert.Empty(profile.Comments);
        Assert.Equal([1, 0, 0, 0, 0], profile.Distribution);
        Assert.Equal(1.0, profile.Average);
        Assert.Equal(1, profile.Count);
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
    }

    /// <summary>UC-06 5a: yönetici gizlenmiş yorumu da görür, puanlayanın adını bilir; yanlış gizlemeyi geri alabilir.</summary>
    [Fact]
    public async Task Moderation_ListsHiddenComments_AndCanRestoreThem()
    {
        var context = new RatingTestContext();
        var job = context.Completed();
        await context.Service.GiveAsync(context.Driver.Id, job.Id, RatingTestContext.Input(1, "Uygunsuz yorum"), CancellationToken.None);
        var ratingId = context.Ratings.Items.Single().Id;

        var hidden = await context.Service.HideCommentAsync(ratingId, CancellationToken.None);
        var list = await context.Service.ListForModerationAsync(context.Shipper.Id, CancellationToken.None);
        var restored = await context.Service.ShowCommentAsync(ratingId, CancellationToken.None);
        var profile = await context.Service.GetProfileAsync(context.Shipper.Id, CancellationToken.None);

        Assert.True(hidden.CommentHidden);
        var item = Assert.Single(list);
        Assert.Equal("Mehmet Demir", item.RaterName);
        Assert.Equal("Uygunsuz yorum", item.Comment);
        Assert.True(item.CommentHidden);
        Assert.Equal(job.Id, item.JobId);
        Assert.False(restored.CommentHidden);
        Assert.Equal("Uygunsuz yorum", Assert.Single(profile.Comments).Comment);
        Assert.Empty(await context.Service.ListForModerationAsync(context.Driver.Id, CancellationToken.None));
    }

    [Fact]
    public async Task ProfileWithoutRatings_HasNoAverage_AndAdminsHaveNoProfile()
    {
        var context = new RatingTestContext();
        var admin = User.CreateAdmin("+905550000000", TestData.Now);
        context.Users.Add(admin);

        var profile = await context.Service.GetProfileAsync(context.Driver.Id, CancellationToken.None);
        var adminProfile = await Assert.ThrowsAsync<AppException>(() => context.Service.GetProfileAsync(admin.Id, CancellationToken.None));
        var missing = await Assert.ThrowsAsync<AppException>(() => context.Service.GetProfileAsync(Guid.NewGuid(), CancellationToken.None));

        Assert.Null(profile.Average);
        Assert.Equal(0, profile.Count);
        Assert.Empty(profile.Comments);
        Assert.Equal(AppErrorCode.NotFound, adminProfile.Code);
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
    }
}
