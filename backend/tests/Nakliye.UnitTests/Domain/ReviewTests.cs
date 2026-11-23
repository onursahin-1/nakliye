using Nakliye.Domain.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Domain;

public sealed class VknTests
{
    [Theory]
    [InlineData("1234567890")]
    [InlineData("0987654322")]
    [InlineData("4567890128")]
    [InlineData("6340192786")]
    public void Valid_CheckDigit_IsAccepted(string vkn)
    {
        Assert.True(Vkn.IsValid(vkn));
        Assert.Equal(vkn[9] - '0', Vkn.CheckDigit(vkn));
    }

    [Theory]
    [InlineData("1234567891")] // son hane yanlış
    [InlineData("1243567890")] // iki rakamın yeri değişmiş
    [InlineData("123456789")]
    [InlineData("12345678901")]
    [InlineData("12345abcde")]
    [InlineData("")]
    [InlineData(null)]
    public void Invalid_IsRejected(string? vkn)
    {
        Assert.False(Vkn.IsValid(vkn));
    }

    [Fact]
    public void Company_RejectsWrongCheckDigit()
    {
        var ex = Assert.Throws<DomainException>(() => Company.Create(Guid.NewGuid(), "Uludağ Gıda A.Ş.", "1234567891"));

        Assert.Contains("geçersiz", ex.Message, StringComparison.Ordinal);
    }
}

/// <summary>UC-08: belge bazında karar ve hesabın açılması/reddedilmesi.</summary>
public sealed class ApplicationReviewTests
{
    private static readonly Guid AdminId = Guid.NewGuid();
    private static readonly DateOnly NextYear = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    private static (User User, List<Document> Documents) SubmittedDriver(bool withAdr = false)
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        var documents = new List<Document>
        {
            Upload(user, DocumentType.DriverLicense, 2, NextYear),
            Upload(user, DocumentType.Src, 1, null),
        };
        if (withAdr)
        {
            documents.Add(Upload(user, DocumentType.Adr, 1, NextYear));
        }

        user.SubmitForReview(TestData.Now);
        return (user, documents);
    }

    private static Document Upload(User user, DocumentType type, int files, DateOnly? validUntil) =>
        Document.Upload(
            user,
            type,
            validUntil,
            Enumerable.Range(0, files).Select(i => new StoredFile($"documents/{type}-{i}-{Guid.NewGuid():N}.jpg", "image/jpeg", 10)).ToList(),
            TestData.Now);

    private static DocumentDecision Ok(DocumentType type) => new(type, true, null);

    private static DocumentDecision No(DocumentType type, string reason = "Fotoğraf bulanık, belge okunmuyor.") => new(type, false, reason);

    [Fact]
    public void AllApproved_ActivatesAccount_AndRecordsEachDecision()
    {
        var (user, documents) = SubmittedDriver(withAdr: true);

        var reviews = ApplicationReview.Decide(
            user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src), Ok(DocumentType.Adr)], AdminId, TestData.Now);

        Assert.Equal(UserStatus.Active, user.Status);
        Assert.All(documents, d => Assert.Equal(DocumentStatus.Approved, d.Status));
        Assert.All(documents, d => Assert.Equal(AdminId, d.ReviewedBy));
        Assert.Equal(3, reviews.Count);
        Assert.All(reviews, r => Assert.True(r.Approved));
        Assert.All(reviews, r => Assert.Equal(user.Id, r.UserId));
    }

    [Fact]
    public void AnyRejected_RejectsApplication_ButKeepsApprovedDocuments()
    {
        var (user, documents) = SubmittedDriver();

        var reviews = ApplicationReview.Decide(
            user, documents, [Ok(DocumentType.DriverLicense), No(DocumentType.Src)], AdminId, TestData.Now);

        Assert.Equal(UserStatus.Rejected, user.Status);
        Assert.False(user.IsUnderReview);
        Assert.Equal(DocumentStatus.Approved, documents[0].Status);
        Assert.Equal(DocumentStatus.Rejected, documents[1].Status);
        Assert.Equal("Fotoğraf bulanık, belge okunmuyor.", documents[1].RejectionReason);
        var rejected = Assert.Single(reviews, r => !r.Approved);
        Assert.Equal("Fotoğraf bulanık, belge okunmuyor.", rejected.Reason);
    }

    [Fact]
    public void Resubmission_OnlyNeedsDecisionForReplacedDocument()
    {
        var (user, documents) = SubmittedDriver();
        ApplicationReview.Decide(user, documents, [Ok(DocumentType.DriverLicense), No(DocumentType.Src)], AdminId, TestData.Now);

        // Kullanıcı SRC'yi yeniden yükler (eskisinin yerini alır) ve tekrar gönderir.
        documents[1] = Upload(user, DocumentType.Src, 1, null);
        user.SubmitForReview(TestData.Now.AddHours(1));

        ApplicationReview.Decide(user, documents, [Ok(DocumentType.Src)], AdminId, TestData.Now.AddHours(2));

        Assert.Equal(UserStatus.Active, user.Status);
    }

    [Fact]
    public void EveryPendingDocument_NeedsADecision()
    {
        var (user, documents) = SubmittedDriver();

        var ex = Assert.Throws<DomainException>(() =>
            ApplicationReview.Decide(user, documents, [Ok(DocumentType.DriverLicense)], AdminId, TestData.Now));

        Assert.Contains("Bekleyen her belge", ex.Message, StringComparison.Ordinal);
        Assert.Equal(UserStatus.PendingApproval, user.Status);
        Assert.All(documents, d => Assert.Equal(DocumentStatus.Pending, d.Status));
    }

    [Fact]
    public void Decision_ForDocumentThatIsNotPending_IsRejected()
    {
        var (user, documents) = SubmittedDriver();

        Assert.Throws<DomainException>(() => ApplicationReview.Decide(
            user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src), Ok(DocumentType.Adr)], AdminId, TestData.Now));
    }

    [Fact]
    public void DuplicateDecision_IsRejected()
    {
        var (user, documents) = SubmittedDriver();

        Assert.Throws<DomainException>(() => ApplicationReview.Decide(
            user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src), No(DocumentType.Src)], AdminId, TestData.Now));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    [InlineData("kötü")]
    public void Rejection_NeedsAMeaningfulReason(string? reason)
    {
        var (user, documents) = SubmittedDriver();

        Assert.Throws<DomainException>(() => ApplicationReview.Decide(
            user, documents, [Ok(DocumentType.DriverLicense), new DocumentDecision(DocumentType.Src, false, reason)], AdminId, TestData.Now));
    }

    [Fact]
    public void ApplicationNotUnderReview_CannotBeDecided()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        var documents = new List<Document> { Upload(user, DocumentType.DriverLicense, 2, NextYear), Upload(user, DocumentType.Src, 1, null) };

        var ex = Assert.Throws<DomainException>(() =>
            ApplicationReview.Decide(user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src)], AdminId, TestData.Now));

        Assert.Contains("inceleme beklemiyor", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void ExpiredWhileWaiting_CannotBeApproved_ButCanBeRejected()
    {
        var (user, documents) = SubmittedDriver();
        var afterExpiry = TestData.Now.AddYears(1).AddDays(1);

        Assert.Throws<DomainException>(() =>
            ApplicationReview.Decide(user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src)], AdminId, afterExpiry));

        ApplicationReview.Decide(
            user, documents, [No(DocumentType.DriverLicense, "Belgenin süresi dolmuş."), Ok(DocumentType.Src)], AdminId, afterExpiry);
        Assert.Equal(UserStatus.Rejected, user.Status);
    }

    [Fact]
    public void ForeignDocuments_AreRejected()
    {
        var (user, documents) = SubmittedDriver();
        var other = User.Register("+905329876543", UserRole.Driver, TestData.Now);
        documents.Add(Upload(other, DocumentType.Adr, 1, NextYear));

        Assert.Throws<DomainException>(() =>
            ApplicationReview.Decide(user, documents, [Ok(DocumentType.DriverLicense), Ok(DocumentType.Src)], AdminId, TestData.Now));
    }
}

/// <summary>UC-01 4a: aktif hesabın sonradan yüklediği belgenin incelenmesi.</summary>
public sealed class DocumentUpdateReviewTests
{
    private static readonly Guid AdminId = Guid.NewGuid();
    private static readonly DateOnly NextYear = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    private static Document Upload(User user, DocumentType type, int files) =>
        Document.Upload(
            user, type, NextYear,
            Enumerable.Range(0, files).Select(i => new StoredFile($"documents/{type}-{i}-{Guid.NewGuid():N}.jpg", "image/jpeg", 10)).ToList(),
            TestData.Now);

    private static (User User, List<Document> Documents) ActiveDriver()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        var license = Upload(user, DocumentType.DriverLicense, 2);
        license.Approve(AdminId, TestData.Now);
        user.Activate();
        return (user, [license]);
    }

    [Fact]
    public void Approving_LaterDocument_KeepsAccountActive()
    {
        var (user, documents) = ActiveDriver();
        documents.Add(Upload(user, DocumentType.Adr, 1));

        var reviews = ApplicationReview.Decide(user, documents, [new DocumentDecision(DocumentType.Adr, true, null)], AdminId, TestData.Now);

        Assert.Equal(UserStatus.Active, user.Status);
        Assert.Equal(DocumentStatus.Approved, documents[1].Status);
        Assert.Single(reviews);
    }

    [Fact]
    public void Rejecting_LaterDocument_KeepsAccountActive()
    {
        var (user, documents) = ActiveDriver();
        documents.Add(Upload(user, DocumentType.Adr, 1));

        ApplicationReview.Decide(user, documents, [new DocumentDecision(DocumentType.Adr, false, "Belge okunmuyor.")], AdminId, TestData.Now);

        Assert.Equal(UserStatus.Active, user.Status);
        Assert.Equal(DocumentStatus.Rejected, documents[1].Status);
    }

    [Fact]
    public void ActiveAccount_WithoutPendingDocument_HasNothingToDecide()
    {
        var (user, documents) = ActiveDriver();

        Assert.Throws<DomainException>(() =>
            ApplicationReview.Decide(user, documents, [new DocumentDecision(DocumentType.Adr, true, null)], AdminId, TestData.Now));
    }
}
