using Nakliye.Domain.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Domain;

public sealed class AccountTests
{
    [Theory]
    [InlineData(UserStatus.Active)]
    [InlineData(UserStatus.PendingApproval)]
    [InlineData(UserStatus.Rejected)]
    public void Suspension_RemembersAndRestoresThePreviousStatus(UserStatus before)
    {
        var user = UserIn(before);

        user.Suspend("  Sahte belge şüphesi.  ");

        Assert.Equal(UserStatus.Suspended, user.Status);
        Assert.Equal("Sahte belge şüphesi.", user.SuspensionReason);

        user.Reactivate();

        Assert.Equal(before, user.Status);
        Assert.Null(user.SuspensionReason);
        Assert.Null(user.StatusBeforeSuspension);
    }

    [Theory]
    [InlineData("")]
    [InlineData("kötü")]
    public void Suspension_NeedsAReason(string reason)
    {
        var user = UserIn(UserStatus.Active);

        Assert.Throws<DomainException>(() => user.Suspend(reason));
        Assert.Equal(UserStatus.Active, user.Status);
    }

    [Fact]
    public void SuspendedOrDeleted_CannotBeSuspendedAgain()
    {
        var suspended = UserIn(UserStatus.Active);
        suspended.Suspend("Şikâyet inceleniyor.");
        var deleted = UserIn(UserStatus.Active);
        deleted.Anonymize(TestData.Now);

        Assert.Throws<DomainException>(() => suspended.Suspend("Tekrar deneme."));
        Assert.Throws<DomainException>(() => deleted.Suspend("Tekrar deneme."));
        Assert.Throws<DomainException>(() => UserIn(UserStatus.Active).Reactivate());
    }

    [Fact]
    public void Anonymize_RemovesNameAndPhone_AndFreesTheNumber()
    {
        var user = UserIn(UserStatus.Active);
        user.SetFullName("Mehmet Demir");

        user.Anonymize(TestData.Now);

        Assert.True(user.IsDeleted);
        Assert.Null(user.FullName);
        Assert.Equal(User.DeletedPhonePrefix + user.Id.ToString("N"), user.Phone);
        Assert.DoesNotContain("5321234567", user.Phone, StringComparison.Ordinal);
        Assert.Equal(TestData.Now, user.DeletedAt);
        Assert.Throws<DomainException>(() => user.Anonymize(TestData.Now));
    }

    [Fact]
    public void AccountEvent_RequiresUserAndActor()
    {
        Assert.Throws<DomainException>(() => AccountEvent.Record(Guid.Empty, AccountEventType.Suspended, Guid.NewGuid(), TestData.Now));
        Assert.Throws<DomainException>(() => AccountEvent.Record(Guid.NewGuid(), AccountEventType.Suspended, Guid.Empty, TestData.Now));
    }

    private static User UserIn(UserStatus status)
    {
        var user = User.Register("+905321234567", UserRole.Driver, TestData.Now);
        if (status == UserStatus.Active)
        {
            user.Activate();
        }
        else if (status == UserStatus.Rejected)
        {
            user.SubmitForReview(TestData.Now);
            user.Reject();
        }

        return user;
    }
}
