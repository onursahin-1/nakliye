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
    [Fact]
    public void Upload_RejectsExpiredDocument()
    {
        var yesterday = DateOnly.FromDateTime(TestData.Now.UtcDateTime).AddDays(-1);

        Assert.Throws<DomainException>(() => Document.Upload(Guid.NewGuid(), DocumentType.Adr, "docs/adr.pdf", yesterday, TestData.Now));
    }

    [Fact]
    public void Approve_SetsReviewer_AndCannotBeReviewedTwice()
    {
        var document = Document.Upload(Guid.NewGuid(), DocumentType.Src, "docs/src.pdf", new DateOnly(2028, 3, 1), TestData.Now);
        var admin = Guid.NewGuid();

        document.Approve(admin, TestData.Now);

        Assert.Equal(DocumentStatus.Approved, document.Status);
        Assert.Equal(admin, document.ReviewedBy);
        Assert.True(document.IsValidOn(new DateOnly(2027, 1, 1)));
        Assert.Throws<DomainException>(() => document.Reject(admin, "Okunmuyor", TestData.Now));
    }

    [Fact]
    public void Reject_RequiresReason()
    {
        var document = Document.Upload(Guid.NewGuid(), DocumentType.DriverLicense, "docs/ehliyet.jpg", new DateOnly(2030, 1, 1), TestData.Now);

        Assert.Throws<DomainException>(() => document.Reject(Guid.NewGuid(), " ", TestData.Now));
    }
}

public sealed class ProfileTests
{
    [Fact]
    public void Preferences_AreDeduplicated_AndRequireARegion()
    {
        var profile = DriverProfile.CreateFor(Guid.NewGuid());

        profile.UpdatePreferences(
            [AdrClass.Gases, AdrClass.Gases, AdrClass.FlammableLiquids],
            [CargoType.DryFood],
            [Region.Marmara, Region.Marmara],
            1200);

        Assert.Equal([AdrClass.Gases, AdrClass.FlammableLiquids], profile.AdrClasses);
        Assert.Equal([Region.Marmara], profile.Regions);
        Assert.Throws<DomainException>(() => profile.UpdatePreferences([], [CargoType.DryFood], [], 500));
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
