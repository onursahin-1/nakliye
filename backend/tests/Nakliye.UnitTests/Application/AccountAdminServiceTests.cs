using Nakliye.Application.Abstractions;
using Nakliye.Application.Accounts;
using Nakliye.Application.Common;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeVehicleRepository : IVehicleRepository
{
    public List<Vehicle> Items { get; } = [];

    public Task<Vehicle?> FindForDriverAsync(Guid driverId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(v => v.DriverId == driverId));

    public Task<IReadOnlyList<Vehicle>> ListForDriversAsync(IReadOnlyCollection<Guid> driverIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Vehicle>>(Items.Where(v => driverIds.Contains(v.DriverId)).ToList());

    /// <summary>Hesap durumu serviste ayrıca denetlenir; burada yalnızca dorse süzülür.</summary>
    public Task<IReadOnlyList<Guid>> ListActiveDriverIdsWithTrailerAsync(TrailerType trailer, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Guid>>(Items.Where(v => v.TrailerType == trailer).Select(v => v.DriverId).ToList());

    public Task<bool> IsPlateTakenAsync(string plate, Guid exceptDriverId, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Any(v => v.Plate == plate && v.DriverId != exceptDriverId));

    public void Add(Vehicle vehicle) => Items.Add(vehicle);

    public void Remove(Vehicle vehicle) => Items.Remove(vehicle);
}

/// <summary>Hesap sorgularını diğer sahte depoların listeleri üzerinden yanıtlar.</summary>
internal sealed class FakeAccountRepository(
    FakeUserRepository users,
    FakeCompanyRepository companies,
    FakeDocumentRepository documents,
    FakeVehicleRepository vehicles) : IAccountRepository
{
    public List<AccountEvent> Events { get; } = [];

    public HashSet<Guid> UsersWithOpenJobs { get; } = [];

    public List<Guid> RevokedSessionsFor { get; } = [];

    public Task<UserPage> SearchAsync(UserSearch search, CancellationToken cancellationToken)
    {
        var rows = users.Items
            .Where(u => !u.IsDeleted && (search.Role is null || u.Role == search.Role) && (search.Status is null || u.Status == search.Status))
            .Select(u => new UserRow(u, companies.Items.SingleOrDefault(c => c.UserId == u.Id)?.Name, companies.Items.SingleOrDefault(c => c.UserId == u.Id)?.TaxNumber))
            .Where(r => search.Query is null || Matches(r, search.Query))
            .OrderByDescending(r => r.User.CreatedAt)
            .ToList();
        var page = rows.Skip((search.Page - 1) * search.PageSize).Take(search.PageSize).ToList();
        return Task.FromResult(new UserPage(page, rows.Count));
    }

    public Task<int> CountActiveAdminsAsync(CancellationToken cancellationToken) =>
        Task.FromResult(users.Items.Count(u => u.Role == UserRole.Admin && u.Status == UserStatus.Active));

    public Task<bool> HasOpenJobsAsync(Guid userId, CancellationToken cancellationToken) => Task.FromResult(UsersWithOpenJobs.Contains(userId));

    public Task<IReadOnlyList<string>> RemovePersonalDataAsync(User user, CancellationToken cancellationToken)
    {
        var docs = documents.Items.Where(d => d.UserId == user.Id).ToList();
        docs.ForEach(d => documents.Items.Remove(d));
        vehicles.Items.RemoveAll(v => v.DriverId == user.Id);
        companies.Items.RemoveAll(c => c.UserId == user.Id);
        return Task.FromResult<IReadOnlyList<string>>(docs.SelectMany(d => d.Files.Select(f => f.FileKey)).ToList());
    }

    public Task RevokeSessionsAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        RevokedSessionsFor.Add(userId);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<AccountEvent>> ListEventsAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<AccountEvent>>(Events.Where(e => e.UserId == userId).ToList());

    public void AddEvent(AccountEvent accountEvent) => Events.Add(accountEvent);

    /// <summary>Son giriş ve emanet tutarı gerçek sorguyla entegrasyon testinde denenir; burada elle verilir.</summary>
    public Dictionary<Guid, UserActivity> Activity { get; } = [];

    public Task<IReadOnlyDictionary<Guid, UserActivity>> ActivityAsync(IReadOnlyCollection<User> users, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyDictionary<Guid, UserActivity>>(users
            .Where(u => Activity.ContainsKey(u.Id))
            .DistinctBy(u => u.Id)
            .ToDictionary(u => u.Id, u => Activity[u.Id]));

    private static bool Matches(UserRow row, string query) =>
        (row.User.FullName?.Contains(query, StringComparison.OrdinalIgnoreCase) ?? false)
        || (row.CompanyName?.Contains(query, StringComparison.OrdinalIgnoreCase) ?? false)
        || row.User.Phone.Contains(query, StringComparison.Ordinal)
        || (row.TaxNumber?.Contains(query, StringComparison.Ordinal) ?? false);
}

internal sealed class AccountTestContext
{
    public AccountTestContext()
    {
        Admin = User.CreateAdmin("+905550000001", TestData.Now);
        Users.Add(Admin);
        Accounts = new FakeAccountRepository(Users, Companies, Documents, Vehicles);
        Service = new AccountAdminService(Users, Accounts, Companies, Documents, Reviews, Vehicles, Storage, UnitOfWork, Clock, Ratings);
    }

    public FakeRatingRepository Ratings { get; } = new();

    public User Admin { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeDocumentReviewRepository Reviews { get; } = new();

    public FakeVehicleRepository Vehicles { get; } = new();

    public FakeFileStorage Storage { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public FakeAccountRepository Accounts { get; }

    public AccountAdminService Service { get; }

    public User ActiveDriver(string phone = "+905321111111")
    {
        var user = User.Register(phone, UserRole.Driver, TestData.Now);
        user.SetFullName("Hasan Kaya");
        user.Activate();
        Users.Add(user);
        var file = new StoredFile($"documents/{user.Id:N}/src.jpg", "image/jpeg", 3);
        Storage.Files[file.FileKey] = ([1, 2, 3], file.ContentType);
        Documents.Add(Document.Upload(user, DocumentType.Src, null, [file], TestData.Now));
        Vehicles.Add(Vehicle.Register(user.Id, "34 HK 902", TrailerType.Curtainsider, 24m));
        return user;
    }
}

/// <summary>Yönetici hesap işlemleri: askıya alma, yeniden açma, silme, yönetici ekleme.</summary>
public sealed class AccountAdminServiceTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    [Fact]
    public async Task Suspend_ClosesSessions_RecordsReason_AndReactivateRestores()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();

        var suspended = await ctx.Service.SuspendAsync(ctx.Admin.Id, driver.Id, "Sahte belge şüphesi.", None);

        Assert.Equal(UserStatus.Suspended, suspended.Status);
        Assert.Equal([driver.Id], ctx.Accounts.RevokedSessionsFor);
        var item = Assert.Single(suspended.History, h => h.Kind == HistoryKind.Suspended);
        Assert.Equal("Sahte belge şüphesi.", item.Reason);
        Assert.Equal(ctx.Admin.Phone, item.ActorPhone);
        Assert.False(suspended.CanSuspend);

        var reactivated = await ctx.Service.ReactivateAsync(ctx.Admin.Id, driver.Id, None);

        Assert.Equal(UserStatus.Active, reactivated.Status);
        Assert.Contains(reactivated.History, h => h.Kind == HistoryKind.Reactivated);
    }

    [Fact]
    public async Task Delete_AnonymizesUser_RemovesDocumentsAndFiles()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();

        await ctx.Service.DeleteAsync(ctx.Admin.Id, driver.Id, "Kullanıcı hesabının silinmesini istedi.", None);

        Assert.True(driver.IsDeleted);
        Assert.Null(driver.FullName);
        Assert.Empty(ctx.Documents.Items);
        Assert.Empty(ctx.Vehicles.Items);
        Assert.Empty(ctx.Storage.Files);
        Assert.Contains(ctx.Accounts.Events, e => e.UserId == driver.Id && e.Type == AccountEventType.Deleted && e.ActorId == ctx.Admin.Id);
        var gone = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetAsync(ctx.Admin.Id, driver.Id, None));
        Assert.Equal(AppErrorCode.NotFound, gone.Code);
        Assert.Equal(0, (await ctx.Service.ListAsync(new UserSearch(UserRole.Driver, null, null, 1, 50), None)).Total);
    }

    [Fact]
    public async Task UserWithOpenJob_CannotBeDeleted()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();
        ctx.Accounts.UsersWithOpenJobs.Add(driver.Id);

        var detail = await ctx.Service.GetAsync(ctx.Admin.Id, driver.Id, None);
        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DeleteAsync(ctx.Admin.Id, driver.Id, "Kullanıcı hesabının silinmesini istedi.", None));

        Assert.False(detail.CanDelete);
        Assert.True(detail.CanSuspend);
        Assert.Equal(AppErrorCode.Conflict, ex.Code);
        Assert.False(driver.IsDeleted);
    }

    [Fact]
    public async Task Admin_CannotSuspendOrDeleteSelf_ButCanManageOtherAdmins()
    {
        var ctx = new AccountTestContext();
        var other = User.CreateAdmin("+905550000002", TestData.Now);
        ctx.Users.Add(other);

        var self = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SuspendAsync(ctx.Admin.Id, ctx.Admin.Id, "Kendimi deniyorum.", None));
        var selfDelete = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DeleteAsync(ctx.Admin.Id, ctx.Admin.Id, "Deneme gerekçesi", None));
        Assert.Contains("Kendi hesabını", self.Message, StringComparison.Ordinal);
        Assert.Equal(AppErrorCode.Conflict, selfDelete.Code);

        await ctx.Service.SuspendAsync(ctx.Admin.Id, other.Id, "Görevden ayrıldı.", None);
        await ctx.Service.ReactivateAsync(ctx.Admin.Id, other.Id, None);
        await ctx.Service.DeleteAsync(ctx.Admin.Id, other.Id, "Yönetici ayrıldı.", None);

        Assert.True(other.IsDeleted);
    }

    [Fact]
    public async Task SuspendedAdmin_CannotManageAccounts()
    {
        var ctx = new AccountTestContext();
        var second = User.CreateAdmin("+905550000002", TestData.Now);
        ctx.Users.Add(second);
        await ctx.Service.SuspendAsync(second.Id, ctx.Admin.Id, "Görevden ayrıldı.", None);

        var forbidden = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SuspendAsync(ctx.Admin.Id, second.Id, "Deneme amaçlı.", None));

        Assert.Equal(AppErrorCode.Forbidden, forbidden.Code);
    }

    [Fact]
    public async Task NonAdmin_CannotManageAccounts()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();
        var other = ctx.ActiveDriver("+905322222222");

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SuspendAsync(driver.Id, other.Id, "Yetkisiz deneme.", None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Equal(UserStatus.Active, other.Status);
    }

    [Fact]
    public async Task AddAdmin_CreatesAdmin_AndRefusesNumbersInUse()
    {
        var ctx = new AccountTestContext();
        ctx.ActiveDriver("+905321111111");

        var added = await ctx.Service.AddAdminAsync(ctx.Admin.Id, "+90 533 914 22 07", None);

        Assert.Equal("+905339142207", added.Phone);
        Assert.Equal(UserRole.Admin, added.Role);
        Assert.Contains(ctx.Accounts.Events, e => e.UserId == added.Id && e.Type == AccountEventType.AdminAdded);

        var duplicate = await Assert.ThrowsAsync<AppException>(() => ctx.Service.AddAdminAsync(ctx.Admin.Id, "+905339142207", None));
        var driver = await Assert.ThrowsAsync<AppException>(() => ctx.Service.AddAdminAsync(ctx.Admin.Id, "+905321111111", None));
        Assert.Equal("Bu numara zaten yönetici.", duplicate.Message);
        Assert.Contains("şoför veya işveren", driver.Message, StringComparison.Ordinal);
        await Assert.ThrowsAsync<DomainException>(() => ctx.Service.AddAdminAsync(ctx.Admin.Id, "+90 212 123 45 67", None));
    }

    [Fact]
    public async Task List_FiltersBySearchRoleAndStatus_WithNotes()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();
        var shipper = User.Register("+905323333333", UserRole.Shipper, TestData.Now);
        shipper.SetFullName("Elif Arslan");
        ctx.Users.Add(shipper);
        ctx.Companies.Add(Company.Create(shipper.Id, "Kuzey Lojistik Ltd. Şti.", "1234567890"));
        await ctx.Service.SuspendAsync(ctx.Admin.Id, driver.Id, "Sahte belge şüphesi.", None);

        var byCompany = await ctx.Service.ListAsync(new UserSearch(null, null, "kuzey", 0, 500), None);
        var byTaxNumber = await ctx.Service.ListAsync(new UserSearch(null, null, "123456", 1, 50), None);
        var suspended = await ctx.Service.ListAsync(new UserSearch(null, UserStatus.Suspended, null, 1, 50), None);
        var shippers = await ctx.Service.ListAsync(new UserSearch(UserRole.Shipper, null, null, 1, 50), None);

        Assert.Equal(1, byCompany.Page);
        Assert.Equal(AccountAdminService.MaxPageSize, byCompany.PageSize);
        Assert.Equal(shipper.Id, Assert.Single(byCompany.Items).Id);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", Assert.Single(byTaxNumber.Items).CompanyName);
        Assert.Equal("Sahte belge şüphesi.", Assert.Single(suspended.Items).Note);
        Assert.Equal("Belgelerini henüz göndermedi", Assert.Single(shippers.Items).Note);
    }

    [Fact]
    public async Task Detail_ShowsVehicleDocumentsAndHistoryNewestFirst()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();

        var detail = await ctx.Service.GetAsync(ctx.Admin.Id, driver.Id, None);

        Assert.Equal("34HK902", Assert.Single(detail.Vehicles).Plate);
        Assert.Equal(DocumentType.Src, Assert.Single(detail.Documents).Type);
        Assert.Equal(HistoryKind.Registered, Assert.Single(detail.History).Kind);
        Assert.True(detail.CanDelete);
        Assert.Null(detail.BlockReason);
    }

    /// <summary>Sınır değer: silme gerekçesi 4 ve 301 karakter reddedilir, 5 kabul edilir; hesap reddedilende silinmez.</summary>
    [Fact]
    public async Task Delete_ReasonMustBeBetween5And300Characters()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();

        foreach (var reason in new[] { "Kısa", new string('a', User.MaxReasonLength + 1), "   " })
        {
            var error = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DeleteAsync(ctx.Admin.Id, driver.Id, reason, None));
            Assert.Equal(AppErrorCode.Validation, error.Code);
        }

        Assert.False(driver.IsDeleted);
        await ctx.Service.DeleteAsync(ctx.Admin.Id, driver.Id, "İstek", None);
        Assert.True(driver.IsDeleted);
    }

    /// <summary>Dosya deposu o an silmeyi reddetse de hesap silinir; dosya sahipsiz kalır, temizlik sonra siler.</summary>
    [Fact]
    public async Task Delete_Succeeds_EvenIfTheFileStoreIsDown()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();
        ctx.Storage.FailDeletes = true;

        await ctx.Service.DeleteAsync(ctx.Admin.Id, driver.Id, "Kullanıcı hesabının silinmesini istedi.", None);

        Assert.True(driver.IsDeleted);
        Assert.Empty(ctx.Documents.Items);
        Assert.Single(ctx.Storage.Files);
        Assert.Equal(1, ctx.UnitOfWork.SaveCount);
    }

    /// <summary>
    /// UC-08: listede başvurunun durumu not olarak görünür (inceleniyor / reddedildi); detayda başvuru ve belge
    /// kararları, karar veren yöneticinin telefonuyla, en yenisi önce.
    /// </summary>
    [Fact]
    public async Task ApplicationSteps_AppearInTheListAndTheHistory()
    {
        var ctx = new AccountTestContext();
        var waiting = Applicant(ctx, "+905321110001");
        var rejected = Applicant(ctx, "+905321110002");
        var documents = ctx.Documents.Items.Where(d => d.UserId == rejected.Id).ToList();
        var reviews = ApplicationReview.Decide(rejected, documents, [new DocumentDecision(DocumentType.Src, false, "Fotoğraf okunmuyor.")], ctx.Admin.Id, TestData.Now.AddHours(2));
        ctx.Reviews.Items.AddRange(reviews);

        var list = await ctx.Service.ListAsync(new UserSearch(UserRole.Driver, null, null, 1, 50), None);
        var detail = await ctx.Service.GetAsync(ctx.Admin.Id, rejected.Id, None);

        Assert.Equal("Belgeleri inceleniyor", list.Items.Single(i => i.Id == waiting.Id).Note);
        Assert.Equal("Başvurusu reddedildi; düzeltmesi bekleniyor", list.Items.Single(i => i.Id == rejected.Id).Note);
        Assert.Equal([HistoryKind.DocumentRejected, HistoryKind.Submitted, HistoryKind.Registered], detail.History.Select(h => h.Kind));
        var decision = detail.History[0];
        Assert.Equal(DocumentType.Src, decision.DocumentType);
        Assert.Equal("Fotoğraf okunmuyor.", decision.Reason);
        Assert.Equal(ctx.Admin.Phone, decision.ActorPhone);
    }

    private static User Applicant(AccountTestContext ctx, string phone)
    {
        var user = User.Register(phone, UserRole.Driver, TestData.Now);
        user.SetFullName("Ali Veli");
        ctx.Users.Add(user);
        var file = new StoredFile($"documents/{user.Id:N}/src.jpg", "image/jpeg", 3);
        ctx.Documents.Add(Document.Upload(user, DocumentType.Src, null, [file], TestData.Now));
        user.SubmitForReview(TestData.Now.AddHours(1));
        return user;
    }

    [Fact]
    public async Task ListAndDetail_ShowLastLogin_Rating_AndEscrow()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();
        var shipperId = Guid.NewGuid();
        var lastLogin = TestData.Now.AddHours(-5);
        ctx.Accounts.Activity[driver.Id] = new UserActivity(lastLogin, 18_500m);
        ctx.Ratings.Add(RatingFrom(shipperId, driver.Id, 4));
        ctx.Ratings.Add(RatingFrom(shipperId, driver.Id, 5));

        var item = Assert.Single((await ctx.Service.ListAsync(new UserSearch(UserRole.Driver, null, null, 1, 50), None)).Items);
        var detail = await ctx.Service.GetAsync(ctx.Admin.Id, driver.Id, None);

        Assert.Equal(lastLogin, item.LastLoginAt);
        Assert.Equal(4.5, item.RatingAverage);
        Assert.Equal(2, item.RatingCount);
        Assert.Equal(lastLogin, detail.LastLoginAt);
        Assert.Equal(18_500m, detail.HeldInEscrow);
        Assert.Equal(4.5, detail.RatingAverage);
        Assert.Equal(2, detail.RatingCount);
    }

    [Fact]
    public async Task UserWithoutLoginRatingOrEscrow_ShowsEmptyValues()
    {
        var ctx = new AccountTestContext();
        var driver = ctx.ActiveDriver();

        var item = Assert.Single((await ctx.Service.ListAsync(new UserSearch(UserRole.Driver, null, null, 1, 50), None)).Items);
        var detail = await ctx.Service.GetAsync(ctx.Admin.Id, driver.Id, None);

        Assert.Null(item.LastLoginAt);
        Assert.Null(item.RatingAverage);
        Assert.Equal(0, item.RatingCount);
        Assert.Null(detail.LastLoginAt);
        Assert.Equal(0m, detail.HeldInEscrow);
    }

    private static Rating RatingFrom(Guid shipperId, Guid driverId, int overall)
    {
        var job = Job.Match(Guid.NewGuid(), driverId, shipperId, 18_500m, 0.03m, TestData.Now);
        job.MarkLoaded(TestData.Now);
        job.StartTransit(TestData.Now);
        job.MarkDelivered(TestData.Now);
        job.ConfirmDelivery(TestData.Now);
        return Rating.Give(job, shipperId, new RatingScores(overall, overall, overall, overall), null, TestData.Now);
    }
}
