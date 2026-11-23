using Nakliye.Domain.Auth;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Domain;

public sealed class UserTests
{
    [Theory]
    [InlineData("+905321234567", "+905321234567")]
    [InlineData("+90 532 123 45 67", "+905321234567")]
    public void Register_NormalizesValidTurkishMobileNumbers(string input, string expected)
    {
        var user = User.Register(input, UserRole.Driver, TestData.Now);

        Assert.Equal(expected, user.Phone);
        Assert.Equal(UserStatus.PendingApproval, user.Status);
    }

    [Theory]
    [InlineData("05321234567")]
    [InlineData("+90212123456")]
    [InlineData("+9053212345678")]
    [InlineData("")]
    public void Register_RejectsInvalidPhoneNumbers(string phone)
    {
        Assert.Throws<DomainException>(() => User.Register(phone, UserRole.Shipper, TestData.Now));
    }

    [Fact]
    public void Register_CannotCreateAdmin()
    {
        Assert.Throws<DomainException>(() => User.Register("+905321234567", UserRole.Admin, TestData.Now));
    }

    [Fact]
    public void RejectedUser_CanResubmit_AndThenBeActivated()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);

        user.Reject();
        user.Resubmit();
        user.Activate();

        Assert.Equal(UserStatus.Active, user.Status);
    }

    [Fact]
    public void ActiveUser_CannotBeActivatedAgain()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        user.Activate();

        Assert.Throws<DomainException>(user.Activate);
    }
}

public sealed class OtpChallengeTests
{
    private static OtpChallenge NewChallenge() => OtpChallenge.Create("+905321234567", "hash", TestData.Now);

    [Fact]
    public void CorrectCode_Succeeds_AndCannotBeReused()
    {
        var otp = NewChallenge();

        Assert.Equal(OtpVerificationResult.Success, otp.Verify(true, TestData.Now.AddMinutes(1)));
        Assert.Equal(OtpVerificationResult.Expired, otp.Verify(true, TestData.Now.AddMinutes(2)));
    }

    /// <summary>TC-06 (alan katmanı): 2. hatalı deneme reddedilir, 3. denemede numara 10 dakika kilitlenir.</summary>
    [Fact]
    public void ThirdWrongAttempt_LocksForTenMinutes()
    {
        var otp = NewChallenge();
        var t = TestData.Now.AddMinutes(1);

        Assert.Equal(OtpVerificationResult.Invalid, otp.Verify(false, t));
        Assert.Equal(OtpVerificationResult.Invalid, otp.Verify(false, t));
        Assert.Equal(OtpVerificationResult.Locked, otp.Verify(false, t));

        Assert.Equal(OtpVerificationResult.Locked, otp.Verify(true, t.AddMinutes(9)));
        Assert.False(otp.IsLocked(t.AddMinutes(10)));
    }

    [Fact]
    public void CodeExpiresAfterFiveMinutes()
    {
        var otp = NewChallenge();

        Assert.Equal(OtpVerificationResult.Expired, otp.Verify(true, TestData.Now.AddMinutes(5).AddSeconds(1)));
    }
}

public sealed class DocumentTests
{
    private static readonly User Driver = User.Register("+905321234567", UserRole.Driver, TestData.Now);
    private static readonly User Shipper = User.Register("+905331234567", UserRole.Shipper, TestData.Now);
    private static readonly DateOnly NextYear = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddYears(1);

    private static List<StoredFile> Files(int count) =>
        Enumerable.Range(0, count).Select(i => new StoredFile($"documents/x/{i}.jpg", "image/jpeg", 1000)).ToList();

    [Fact]
    public void Upload_RejectsExpiredDocument()
    {
        var yesterday = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddDays(-1);

        Assert.Throws<DomainException>(() => Document.Upload(Driver, DocumentType.Adr, yesterday, Files(1), TestData.Now));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    public void DriverLicense_NeedsFrontAndBack(int fileCount)
    {
        var ex = Assert.Throws<DomainException>(() => Document.Upload(Driver, DocumentType.DriverLicense, NextYear, Files(fileCount), TestData.Now));

        Assert.Contains("ön ve arka", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void DriverLicense_KeepsFileOrder()
    {
        var document = Document.Upload(Driver, DocumentType.DriverLicense, NextYear, Files(2), TestData.Now);

        Assert.Equal([0, 1], document.Files.Select(f => f.Index));
        Assert.Equal(document.Id, document.Files[1].DocumentId);
        Assert.Equal(DocumentStatus.Pending, document.Status);
    }

    [Fact]
    public void ValidityDate_IsRequiredForLicenseAndAdr_ButOptionalForSrc()
    {
        Assert.Throws<DomainException>(() => Document.Upload(Driver, DocumentType.DriverLicense, null, Files(2), TestData.Now));
        Assert.Throws<DomainException>(() => Document.Upload(Driver, DocumentType.Adr, null, Files(1), TestData.Now));

        var src = Document.Upload(Driver, DocumentType.Src, null, Files(1), TestData.Now);

        Assert.Null(src.ValidUntil);
    }

    [Fact]
    public void TaxCertificate_IgnoresValidityDate()
    {
        var document = Document.Upload(Shipper, DocumentType.TaxCertificate, NextYear, Files(1), TestData.Now);

        Assert.Null(document.ValidUntil);
    }

    [Fact]
    public void DocumentType_MustMatchRole()
    {
        Assert.Throws<DomainException>(() => Document.Upload(Shipper, DocumentType.Src, null, Files(1), TestData.Now));
        Assert.Throws<DomainException>(() => Document.Upload(Driver, DocumentType.TaxCertificate, null, Files(1), TestData.Now));
    }

    [Fact]
    public void Approve_SetsReviewer_AndCannotBeReviewedTwice()
    {
        var document = Document.Upload(Driver, DocumentType.Src, new DateOnly(2028, 3, 1), Files(1), TestData.Now);
        var admin = Guid.NewGuid();

        document.Approve(admin, TestData.Now);

        Assert.Equal(DocumentStatus.Approved, document.Status);
        Assert.Equal(admin, document.ReviewedBy);
        Assert.True(document.IsValidOn(new DateOnly(2027, 1, 1)));
        Assert.False(document.IsValidOn(new DateOnly(2028, 3, 2)));
        Assert.Throws<DomainException>(() => document.Reject(admin, "Okunmuyor", TestData.Now));
    }

    [Fact]
    public void ApprovedDocumentWithoutExpiry_StaysValid()
    {
        var document = Document.Upload(Driver, DocumentType.Src, null, Files(1), TestData.Now);

        document.Approve(Guid.NewGuid(), TestData.Now);

        Assert.True(document.IsValidOn(new DateOnly(2040, 1, 1)));
    }

    [Fact]
    public void Reject_RequiresReason()
    {
        var document = Document.Upload(Driver, DocumentType.DriverLicense, new DateOnly(2030, 1, 1), Files(2), TestData.Now);

        Assert.Throws<DomainException>(() => document.Reject(Guid.NewGuid(), " ", TestData.Now));
    }

    [Fact]
    public void Rules_ListRequiredDocumentsPerRole()
    {
        Assert.Equal(
            [DocumentType.DriverLicense, DocumentType.Src],
            DocumentRules.ForRole(UserRole.Driver).Where(r => r.Required).Select(r => r.Type));
        Assert.Equal([DocumentType.TaxCertificate], DocumentRules.ForRole(UserRole.Shipper).Select(r => r.Type));
    }
}

public sealed class SubmissionTests
{
    [Fact]
    public void Submit_MarksUnderReview_AndCannotBeRepeated()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);

        user.SubmitForReview(TestData.Now);

        Assert.True(user.IsUnderReview);
        Assert.Equal(TestData.Now, user.SubmittedAt);
        Assert.Throws<DomainException>(() => user.SubmitForReview(TestData.Now));
    }

    [Fact]
    public void RejectedUser_CanSubmitAgain()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        user.SubmitForReview(TestData.Now);
        user.Reject();

        user.SubmitForReview(TestData.Now.AddDays(1));

        Assert.Equal(UserStatus.PendingApproval, user.Status);
        Assert.Equal(TestData.Now.AddDays(1), user.SubmittedAt);
    }

    [Fact]
    public void ActiveUser_CannotSubmit()
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        user.Activate();

        Assert.Throws<DomainException>(() => user.SubmitForReview(TestData.Now));
    }

    [Fact]
    public void Company_ValidatesOnUpdate()
    {
        var company = Company.Create(Guid.NewGuid(), "Uludağ Gıda A.Ş.", "1234567890");

        company.Update("Uludağ Gıda Ltd.", " 0987654322 ");

        Assert.Equal("0987654322", company.TaxNumber);
        Assert.Throws<DomainException>(() => company.Update("AB", "0987654322"));
        Assert.Throws<DomainException>(() => company.Update("Uludağ Gıda", "123"));
    }
}

public sealed class ProfileTests
{
    [Fact]
    public void Preferences_AreDeduplicated_AndRequireARegion()
    {
        var profile = DriverProfile.CreateFor(Guid.NewGuid());

        profile.UpdatePreferences(
            TrailerType.Curtainsider,
            [AdrClass.Gases, AdrClass.Gases, AdrClass.FlammableLiquids],
            [CargoType.DryFood],
            [Region.Marmara, Region.Marmara],
            1200);

        Assert.Equal([AdrClass.Gases, AdrClass.FlammableLiquids], profile.AdrClasses);
        Assert.Equal([Region.Marmara], profile.Regions);
        Assert.Throws<DomainException>(() => profile.UpdatePreferences(TrailerType.Curtainsider, [], [CargoType.DryFood], [], 500));
    }

    [Theory]
    [InlineData("16 MK 482", "16MK482")]
    [InlineData("34abc1234", "34ABC1234")]
    public void Vehicle_NormalizesPlate(string input, string expected)
    {
        Assert.Equal(expected, Vehicle.Register(Guid.NewGuid(), input, TrailerType.Curtainsider, 25m).Plate);
    }

    [Theory]
    [InlineData("00 AB 123")]
    [InlineData("82 AB 123")]
    [InlineData("16 1234")]
    public void Vehicle_RejectsInvalidPlate(string plate)
    {
        Assert.Throws<DomainException>(() => Vehicle.Register(Guid.NewGuid(), plate, TrailerType.Curtainsider, 25m));
    }

    [Theory]
    [InlineData("123456789")]
    [InlineData("12345678901")]
    [InlineData("12345abcde")]
    public void Company_RequiresTenDigitTaxNumber(string taxNumber)
    {
        Assert.Throws<DomainException>(() => Company.Create(Guid.NewGuid(), "Uludağ Gıda A.Ş.", taxNumber));
    }
}
