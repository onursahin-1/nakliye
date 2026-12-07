using Nakliye.Application.Abstractions;
using Nakliye.Application.Admin;
using Nakliye.Application.Common;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeDocumentReviewRepository : IDocumentReviewRepository
{
    public List<DocumentReview> Items { get; } = [];

    public Task<IReadOnlyList<DocumentReview>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<DocumentReview>>(Items.Where(r => r.UserId == userId).OrderBy(r => r.ReviewedAt).ToList());

    public Task<IReadOnlyList<Guid>> ListReviewedUserIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Guid>>(Items.Where(r => userIds.Contains(r.UserId)).Select(r => r.UserId).Distinct().ToList());

    public void Add(DocumentReview review) => Items.Add(review);
}

/// <summary>Kaydederken çakışma bildiren iş birimi: iki yöneticinin aynı anda karar vermesini taklit eder.</summary>
internal sealed class ConflictingUnitOfWork : IUnitOfWork
{
    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        throw new AppException(AppErrorCode.Conflict, "İşlem başka bir istekle çakıştı. Tekrar dene.");

    public Task ExecuteInTransactionAsync(Func<CancellationToken, Task> work, CancellationToken cancellationToken) => work(cancellationToken);
}

internal sealed class AdminTestContext
{
    private static readonly DateOnly NextYear = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    public AdminTestContext(IUnitOfWork? unitOfWork = null)
    {
        Admin = User.CreateAdmin("+905550000001", TestData.Now);
        Users.Add(Admin);
        Users.HasPendingDocuments = id => Documents.Items.Any(d => d.UserId == id && d.Status == DocumentStatus.Pending);
        Service = new AdminReviewService(Users, Companies, Documents, Reviews, Storage, new Notifier(Notifications, Clock), unitOfWork ?? UnitOfWork, Clock);
    }

    public User Admin { get; }

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeCompanyRepository Companies { get; } = new();

    public FakeDocumentRepository Documents { get; } = new();

    public FakeDocumentReviewRepository Reviews { get; } = new();

    public FakeFileStorage Storage { get; } = new();

    public FakeNotificationRepository Notifications { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public AdminReviewService Service { get; }

    /// <summary>Ehliyet ve SRC'si yüklü, başvurusu gönderilmiş şoför.</summary>
    public User SubmittedDriver(string phone, TimeSpan submittedAfter)
    {
        var user = User.Register(phone, UserRole.Driver, TestData.Now);
        user.SetFullName("Mehmet Demir");
        Users.Add(user);
        AddDocument(user, DocumentType.DriverLicense, 2, NextYear);
        AddDocument(user, DocumentType.Src, 1, null);
        user.SubmitForReview(TestData.Now + submittedAfter);
        return user;
    }

    public User SubmittedShipper(string phone, TimeSpan submittedAfter)
    {
        var user = User.Register(phone, UserRole.Shipper, TestData.Now);
        user.SetFullName("Elif Arslan");
        Users.Add(user);
        Companies.Add(Company.Create(user.Id, "Kuzey Lojistik Ltd. Şti.", "1234567890"));
        AddDocument(user, DocumentType.TaxCertificate, 1, null);
        user.SubmitForReview(TestData.Now + submittedAfter);
        return user;
    }

    public Document AddDocument(User user, DocumentType type, int files, DateOnly? validUntil)
    {
        var stored = Enumerable.Range(0, files).Select(i => new StoredFile($"documents/{user.Id:N}/{type}-{i}.jpg", "image/jpeg", 3)).ToList();
        foreach (var file in stored)
        {
            Storage.Files[file.FileKey] = ([1, 2, 3], file.ContentType);
        }

        var document = Document.Upload(user, type, validUntil, stored, TestData.Now);
        Documents.Add(document);
        return document;
    }
}

/// <summary>UC-08: onay kuyruğu, inceleme ve karar (test planı TC-12, TC-13).</summary>
public sealed class AdminReviewServiceTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    private static readonly DocumentDecision[] ApproveDriver =
    [
        new(DocumentType.DriverLicense, true, null),
        new(DocumentType.Src, true, null),
    ];

    [Fact]
    public async Task Queue_ListsOnlySubmittedApplications_OldestFirst()
    {
        var ctx = new AdminTestContext();
        var later = ctx.SubmittedDriver("+905321111111", TimeSpan.FromHours(5));
        var earlier = ctx.SubmittedShipper("+905322222222", TimeSpan.FromHours(1));
        ctx.Users.Add(User.Register("+905323333333", UserRole.Driver, TestData.Now)); // göndermedi

        var queue = await ctx.Service.ListPendingAsync(None);

        Assert.Equal([earlier.Id, later.Id], queue.Select(a => a.UserId));
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", queue[0].CompanyName);
        Assert.Equal([DocumentType.TaxCertificate], queue[0].PendingDocuments);
        Assert.Equal([DocumentType.DriverLicense, DocumentType.Src], queue[1].PendingDocuments);
        Assert.All(queue, a => Assert.False(a.Resubmitted));
    }

    [Fact]
    public async Task Queue_IsEmpty_WhenNothingWaits()
    {
        var ctx = new AdminTestContext();

        Assert.Empty(await ctx.Service.ListPendingAsync(None));
    }

    [Fact]
    public async Task Approving_Everything_ActivatesAccount_AndWritesAuditRecords()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);

        var result = await ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, ApproveDriver, None);

        Assert.Equal(UserStatus.Active, result.Status);
        Assert.Equal(2, ctx.Reviews.Items.Count);
        Assert.All(ctx.Reviews.Items, r => Assert.Equal(ctx.Admin.Id, r.AdminId));
        Assert.Equal(1, ctx.UnitOfWork.SaveCount);
        Assert.Empty(await ctx.Service.ListPendingAsync(None));
    }

    [Fact]
    public async Task Rejecting_ThenResubmitting_ShowsHistory_AndAsksOnlyForReplacedDocument()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);
        DocumentDecision[] rejectSrc = [new(DocumentType.DriverLicense, true, null), new(DocumentType.Src, false, "Fotoğraf bulanık.")];

        var rejected = await ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, rejectSrc, None);
        Assert.Equal(UserStatus.Rejected, rejected.Status);

        // Kullanıcı SRC'yi yeniden yükleyip gönderir.
        ctx.Documents.Items.RemoveAll(d => d.Type == DocumentType.Src);
        ctx.AddDocument(driver, DocumentType.Src, 1, null);
        driver.SubmitForReview(TestData.Now.AddHours(3));

        var queued = Assert.Single(await ctx.Service.ListPendingAsync(None));
        Assert.True(queued.Resubmitted);
        Assert.Equal([DocumentType.Src], queued.PendingDocuments);

        var detail = await ctx.Service.GetAsync(driver.Id, None);
        Assert.True(detail.UnderReview);
        Assert.Equal(2, detail.History.Count);
        var srcHistory = Assert.Single(detail.History, h => !h.Approved);
        Assert.Equal("Fotoğraf bulanık.", srcHistory.Reason);
        Assert.Equal(ctx.Admin.Phone, srcHistory.AdminPhone);
    }

    [Fact]
    public async Task Detail_ForShipper_ShowsCompanyWithTaxNumberCheck()
    {
        var ctx = new AdminTestContext();
        var shipper = ctx.SubmittedShipper("+905322222222", TimeSpan.Zero);

        var detail = await ctx.Service.GetAsync(shipper.Id, None);

        Assert.Equal(new ReviewCompany("Kuzey Lojistik Ltd. Şti.", "1234567890", true), detail.Company);
        var document = Assert.Single(detail.Documents);
        Assert.Equal(DocumentType.TaxCertificate, document.Type);
        Assert.Equal([0], document.Files.Select(f => f.Index));
        Assert.Empty(detail.History);
    }

    [Fact]
    public async Task Detail_ForAdminOrUnknownUser_IsNotFound()
    {
        var ctx = new AdminTestContext();

        var admin = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetAsync(ctx.Admin.Id, None));
        var unknown = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetAsync(Guid.NewGuid(), None));

        Assert.Equal(AppErrorCode.NotFound, admin.Code);
        Assert.Equal(AppErrorCode.NotFound, unknown.Code);
    }

    [Fact]
    public async Task ReadFile_ReturnsDecryptedContent_ForAnyApplicant()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);
        var license = ctx.Documents.Items.Single(d => d.UserId == driver.Id && d.Type == DocumentType.DriverLicense);

        var (content, contentType) = await ctx.Service.ReadFileAsync(license.Id, 1, None);

        Assert.Equal([1, 2, 3], content);
        Assert.Equal("image/jpeg", contentType);
        var missing = await Assert.ThrowsAsync<AppException>(() => ctx.Service.ReadFileAsync(license.Id, 5, None));
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
    }

    [Fact]
    public async Task NonAdmin_CannotDecide()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);
        var other = ctx.SubmittedDriver("+905324444444", TimeSpan.Zero);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DecideAsync(other.Id, driver.Id, ApproveDriver, None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Equal(UserStatus.PendingApproval, driver.Status);
    }

    [Fact]
    public async Task SecondDecision_OnFinishedApplication_IsConflict()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);
        await ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, ApproveDriver, None);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, ApproveDriver, None));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
        Assert.Contains("başka bir yönetici", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ConcurrentDecision_IsReportedAsDecidedByAnotherAdmin()
    {
        var conflicting = new ConflictingUnitOfWork();
        var ctx = new AdminTestContext(conflicting);
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, ApproveDriver, None));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
        Assert.Contains("başka bir yönetici", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task IncompleteDecisions_AreRejectedByDomainRules()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);

        await Assert.ThrowsAsync<DomainException>(() =>
            ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, [new DocumentDecision(DocumentType.Src, true, null)], None));

        Assert.Equal(0, ctx.UnitOfWork.SaveCount);
        Assert.Empty(ctx.Reviews.Items);
    }
}

/// <summary>Yönetici hesaplarının ayardan oluşturulması.</summary>
public sealed class AdminProvisioningTests
{
    [Fact]
    public async Task CreatesMissingAdmins_Once_AndReportsNumbersOwnedByOthers()
    {
        var users = new FakeUserRepository();
        var unitOfWork = new CountingUnitOfWork();
        users.Add(User.Register("+905321234567", UserRole.Driver, TestData.Now));
        var provisioning = new AdminProvisioning(users, unitOfWork, new FakeClock());

        var conflicts = await provisioning.EnsureAdminsAsync(["+90 555 000 00 01", "+905550000001", "+905321234567"], CancellationToken.None);
        var again = await provisioning.EnsureAdminsAsync(["+905550000001"], CancellationToken.None);

        Assert.Equal(["+905321234567"], conflicts);
        Assert.Empty(again);
        var admin = Assert.Single(users.Items, u => u.Role == UserRole.Admin);
        Assert.Equal("+905550000001", admin.Phone);
        Assert.Equal(UserStatus.Active, admin.Status);
        Assert.Equal(1, unitOfWork.SaveCount);
    }
}

/// <summary>UC-01 4a: kuyruktaki belge güncellemeleri.</summary>
public sealed class DocumentUpdateQueueTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    [Fact]
    public async Task ActiveDriversLaterDocument_IsQueuedAsUpdate_AndDecisionKeepsAccountActive()
    {
        var ctx = new AdminTestContext();
        var driver = ctx.SubmittedDriver("+905321111111", TimeSpan.Zero);
        await ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, [new(DocumentType.DriverLicense, true, null), new(DocumentType.Src, true, null)], None);
        Assert.Empty(await ctx.Service.ListPendingAsync(None));

        var adr = ctx.AddDocument(driver, DocumentType.Adr, 1, DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1));

        var queued = Assert.Single(await ctx.Service.ListPendingAsync(None));
        Assert.Equal(ReviewKind.DocumentUpdate, queued.Kind);
        Assert.Equal([DocumentType.Adr], queued.PendingDocuments);
        Assert.Equal(adr.UploadedAt, queued.SubmittedAt);
        Assert.False(queued.Resubmitted);

        var detail = await ctx.Service.GetAsync(driver.Id, None);
        Assert.True(detail.UnderReview);
        Assert.Equal(ReviewKind.DocumentUpdate, detail.Kind);

        var result = await ctx.Service.DecideAsync(ctx.Admin.Id, driver.Id, [new(DocumentType.Adr, true, null)], None);
        Assert.Equal(UserStatus.Active, result.Status);
        Assert.Empty(await ctx.Service.ListPendingAsync(None));
    }
}
