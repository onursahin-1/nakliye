using Nakliye.Application.Common;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-07 adım 5–7: bilgiler, belge yükleme ve başvuru.</summary>
public sealed class OnboardingServiceTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    [Fact]
    public async Task NewDriver_SeesRequiredDocumentsAndMissingItems()
    {
        var ctx = new OnboardingTestContext();

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);

        Assert.Equal([DocumentType.DriverLicense, DocumentType.Src, DocumentType.Adr], view.Documents.Select(d => d.Type));
        Assert.Equal(["fullName", "driverLicense", "src"], view.Missing);
        Assert.True(view.CanEdit);
        Assert.False(view.CanSubmit);
    }

    [Fact]
    public async Task Upload_StoresFilesUnderRandomKeys_AndRecordsContentType()
    {
        var ctx = new OnboardingTestContext();

        var info = await ctx.Service.UploadDocumentAsync(
            ctx.User.Id, DocumentType.DriverLicense, OnboardingTestContext.NextYear,
            [OnboardingTestContext.File(OnboardingTestContext.JpegBytes), OnboardingTestContext.File(OnboardingTestContext.PdfBytes)], None);

        Assert.Equal(2, info.FileCount);
        Assert.Equal(DocumentStatus.Pending, info.Status);
        var document = Assert.Single(ctx.Documents.Items);
        Assert.Equal(["image/jpeg", "application/pdf"], document.Files.Select(f => f.ContentType));
        Assert.All(document.Files, f => Assert.StartsWith($"documents/{ctx.User.Id:N}/", f.FileKey, StringComparison.Ordinal));
        Assert.Equal(2, ctx.Storage.Files.Count);
    }

    [Fact]
    public async Task Upload_RejectsFilesThatAreNotImagesOrPdf()
    {
        var ctx = new OnboardingTestContext();
        var exe = OnboardingTestContext.File([0x4D, 0x5A, 0x90, 0x00]); // "MZ": Windows programı

        var ex = await Assert.ThrowsAsync<AppException>(() =>
            ctx.Service.UploadDocumentAsync(ctx.User.Id, DocumentType.Src, null, [exe], None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
        Assert.Empty(ctx.Storage.Files);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(FileInspector.MaxFileBytes + 1)]
    public async Task Upload_RejectsEmptyOrTooLargeFiles(long length)
    {
        var ctx = new OnboardingTestContext();
        var file = new UploadedFile(new MemoryStream(OnboardingTestContext.JpegBytes), length);

        var ex = await Assert.ThrowsAsync<AppException>(() =>
            ctx.Service.UploadDocumentAsync(ctx.User.Id, DocumentType.Src, null, [file], None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
    }

    [Fact]
    public async Task Upload_BreakingADomainRule_WritesNothingToStorage()
    {
        var ctx = new OnboardingTestContext();

        await Assert.ThrowsAsync<DomainException>(() => ctx.UploadAsync(DocumentType.DriverLicense, files: 1));

        Assert.Empty(ctx.Storage.Files);
        Assert.Empty(ctx.Documents.Items);
    }

    [Fact]
    public async Task Upload_ReplacesPreviousDocument_AndDeletesItsFiles()
    {
        var ctx = new OnboardingTestContext();
        await ctx.UploadAsync(DocumentType.Src);
        var oldKey = Assert.Single(ctx.Storage.Files).Key;

        await ctx.UploadAsync(DocumentType.Src, files: 2);

        var document = Assert.Single(ctx.Documents.Items);
        Assert.Equal(2, document.Files.Count);
        Assert.DoesNotContain(oldKey, ctx.Storage.Files.Keys);
        Assert.Equal(2, ctx.Storage.Files.Count);
    }

    [Fact]
    public async Task Upload_WhenStorageFails_KeepsPreviousDocumentAndLeavesNoOrphans()
    {
        var ctx = new OnboardingTestContext();
        await ctx.UploadAsync(DocumentType.Src);
        var before = ctx.Storage.Files.Keys.ToList();
        ctx.Storage.FailNextSave = true;

        await Assert.ThrowsAsync<IOException>(() => ctx.UploadAsync(DocumentType.Src, files: 2));

        Assert.Single(ctx.Documents.Items);
        Assert.Equal(before, ctx.Storage.Files.Keys);
    }

    [Fact]
    public async Task Upload_CannotReplaceApprovedDocument()
    {
        var ctx = new OnboardingTestContext();
        await ctx.UploadAsync(DocumentType.Src);
        ctx.Documents.Items[0].Approve(Guid.NewGuid(), TestData.Now);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.UploadAsync(DocumentType.Src));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
    }

    [Fact]
    public async Task Submit_WithMissingItems_ListsThem()
    {
        var ctx = new OnboardingTestContext();
        await ctx.UploadAsync(DocumentType.Src);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.SubmitAsync(ctx.User.Id, None));

        Assert.Equal("Göndermeden önce tamamla: ad soyad, sürücü belgesi.", ex.Message);
        Assert.Null(ctx.User.SubmittedAt);
    }

    [Fact]
    public async Task Submit_PutsApplicationUnderReview_AndLocksEditing()
    {
        var ctx = new OnboardingTestContext();
        await ctx.PrepareDriverAsync();

        var view = await ctx.Service.SubmitAsync(ctx.User.Id, None);

        Assert.Equal(TestData.Now, view.User.SubmittedAt);
        Assert.False(view.CanEdit);
        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.UploadAsync(DocumentType.Adr));
        Assert.Equal(AppErrorCode.Conflict, ex.Code);
        Assert.Contains("inceleniyor", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task RejectedDocument_MustBeReplacedBeforeResubmitting()
    {
        var ctx = new OnboardingTestContext();
        await ctx.PrepareDriverAsync();
        await ctx.Service.SubmitAsync(ctx.User.Id, None);
        var src = ctx.Documents.Items.Single(d => d.Type == DocumentType.Src);
        src.Reject(Guid.NewGuid(), "Fotoğraf bulanık", TestData.Now);
        ctx.User.Reject();

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);
        Assert.Equal(["src"], view.Missing);
        var rejected = view.Documents.Single(d => d.Type == DocumentType.Src).Current!;
        Assert.Equal("Fotoğraf bulanık", rejected.RejectionReason);
        Assert.Equal(TestData.Now, rejected.ReviewedAt);
        Assert.Null(view.Documents.Single(d => d.Type == DocumentType.DriverLicense).Current!.ReviewedAt);

        await ctx.UploadAsync(DocumentType.Src);
        var resubmitted = await ctx.Service.SubmitAsync(ctx.User.Id, None);

        Assert.Equal(UserStatus.PendingApproval, resubmitted.User.Status);
        Assert.Empty(resubmitted.Missing);
    }

    [Fact]
    public async Task Shipper_SavesCompany_AndUpdatesIt()
    {
        var ctx = new OnboardingTestContext(UserRole.Shipper);

        await ctx.Service.UpdateProfileAsync(ctx.User.Id, new ProfileInput("Ayşe Demir", "Uludağ Gıda A.Ş.", "1234567890"), None);
        var view = await ctx.Service.UpdateProfileAsync(ctx.User.Id, new ProfileInput("Ayşe Demir", "Uludağ Gıda Ltd.", "1234567890"), None);

        Assert.Equal(new CompanyInfo("Uludağ Gıda Ltd.", "1234567890"), view.Company);
        Assert.Equal("Ayşe Demir", view.User.FullName);
        Assert.Equal(["taxCertificate"], view.Missing);
    }

    [Fact]
    public async Task Shipper_CannotUseAnotherCompanysTaxNumber()
    {
        var ctx = new OnboardingTestContext(UserRole.Shipper);
        ctx.Companies.Add(Company.Create(Guid.NewGuid(), "Başka Firma", "1234567890"));

        var ex = await Assert.ThrowsAsync<AppException>(() =>
            ctx.Service.UpdateProfileAsync(ctx.User.Id, new ProfileInput("Ayşe Demir", "Uludağ Gıda", "1234567890"), None));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
    }

    [Fact]
    public async Task Shipper_CanSubmitWithCompanyAndTaxCertificate()
    {
        var ctx = new OnboardingTestContext(UserRole.Shipper);
        await ctx.Service.UpdateProfileAsync(ctx.User.Id, new ProfileInput("Ayşe Demir", "Uludağ Gıda", "1234567890"), None);
        await ctx.Service.UploadDocumentAsync(
            ctx.User.Id, DocumentType.TaxCertificate, null, [OnboardingTestContext.File(OnboardingTestContext.PdfBytes)], None);

        var view = await ctx.Service.SubmitAsync(ctx.User.Id, None);

        Assert.NotNull(view.User.SubmittedAt);
    }

    [Fact]
    public async Task ReadOwnFile_ReturnsContent_ButHidesOtherUsersFiles()
    {
        var ctx = new OnboardingTestContext();
        var info = await ctx.UploadAsync(DocumentType.Src);

        var (content, contentType) = await ctx.Service.ReadOwnFileAsync(ctx.User.Id, info.Id, 0, None);
        var other = await Assert.ThrowsAsync<AppException>(() => ctx.Service.ReadOwnFileAsync(Guid.NewGuid(), info.Id, 0, None));
        var missingPage = await Assert.ThrowsAsync<AppException>(() => ctx.Service.ReadOwnFileAsync(ctx.User.Id, info.Id, 1, None));

        Assert.Equal(OnboardingTestContext.JpegBytes, content);
        Assert.Equal("image/jpeg", contentType);
        Assert.Equal(AppErrorCode.NotFound, other.Code);
        Assert.Equal(AppErrorCode.NotFound, missingPage.Code);
    }

    [Fact]
    public async Task UnknownUser_IsNotFound()
    {
        var ctx = new OnboardingTestContext();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetAsync(Guid.NewGuid(), None));

        Assert.Equal(AppErrorCode.NotFound, ex.Code);
    }

    [Fact]
    public void FileInspector_RecognizesSupportedFormats()
    {
        Assert.Equal("image/png", FileInspector.DetectContentType([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0]));
        Assert.Equal(".png", FileInspector.ExtensionFor("image/png"));
        Assert.Equal(".pdf", FileInspector.ExtensionFor("application/pdf"));
        Assert.Null(FileInspector.DetectContentType("GIF89a"u8));
    }
}

/// <summary>UC-01 4a: aktif hesabın sonradan belge yüklemesi.</summary>
public sealed class LaterDocumentUploadTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    /// <summary>Ehliyet ve SRC'si onaylanmış, hesabı açılmış şoför.</summary>
    private static async Task<OnboardingTestContext> ActiveDriverAsync()
    {
        var ctx = new OnboardingTestContext();
        await ctx.PrepareDriverAsync();
        foreach (var document in ctx.Documents.Items)
        {
            document.Approve(Guid.NewGuid(), ctx.Clock.UtcNow);
        }

        ctx.User.Activate();
        return ctx;
    }

    [Fact]
    public async Task ActiveDriver_CanAddMissingAdr_ButNotReplaceValidDocuments()
    {
        var ctx = await ActiveDriverAsync();

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);
        Assert.False(view.CanEdit);
        Assert.Equal([false, false, true], view.Documents.Select(d => d.CanUpload));

        var adr = await ctx.UploadAsync(DocumentType.Adr);
        Assert.Equal(DocumentStatus.Pending, adr.Status);
        Assert.Equal(UserStatus.Active, ctx.User.Status);

        var replace = await Assert.ThrowsAsync<AppException>(() => ctx.UploadAsync(DocumentType.DriverLicense, files: 2));
        Assert.Contains("süresi geçmemiş", replace.Message, StringComparison.Ordinal);
        var again = await Assert.ThrowsAsync<AppException>(() => ctx.UploadAsync(DocumentType.Adr));
        Assert.Contains("zaten inceleniyor", again.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ExpiredDocument_CanBeRenewed()
    {
        var ctx = await ActiveDriverAsync();
        ctx.Clock.Advance(TimeSpan.FromDays(400));

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);
        Assert.True(view.Documents.Single(d => d.Type == DocumentType.DriverLicense).CanUpload);

        var renewed = await ctx.Service.UploadDocumentAsync(
            ctx.User.Id, DocumentType.DriverLicense, DateOnly.FromDateTime(ctx.Clock.UtcNow.UtcDateTime).AddYears(5), OnboardingTestContext.Jpegs(2), None);
        Assert.Equal(DocumentStatus.Pending, renewed.Status);
    }

    [Fact]
    public async Task SuspendedDriver_CannotUpload()
    {
        var ctx = await ActiveDriverAsync();
        ctx.User.Suspend("Sahte belge şüphesi.");

        var view = await ctx.Service.GetAsync(ctx.User.Id, None);
        Assert.All(view.Documents, d => Assert.False(d.CanUpload));
        await Assert.ThrowsAsync<AppException>(() => ctx.UploadAsync(DocumentType.Adr));
    }
}
