using Nakliye.Application.Auth;
using Nakliye.Application.Common;
using Nakliye.Domain.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-07 giriş ve kayıt akışı (test planı TC-06).</summary>
public sealed class AuthServiceTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    // --- Kod isteme ---

    [Fact]
    public async Task RequestOtp_SendsSmsAndStoresOnlyTheHash()
    {
        var ctx = new AuthTestContext();

        var result = await ctx.Service.RequestOtpAsync("+90 532 123 45 67", None);

        var (phone, code) = Assert.Single(ctx.Sms.Sent);
        Assert.Equal(AuthTestContext.Phone, phone);
        var stored = Assert.Single(ctx.Otps.Items);
        Assert.NotEqual(code, stored.CodeHash);
        Assert.Equal(TestData.Now.AddMinutes(5), result.ExpiresAt);
        Assert.Equal(TestData.Now.AddSeconds(60), result.ResendAvailableAt);
        Assert.Null(result.DevCode);
    }

    [Fact]
    public async Task RequestOtp_ReturnsCode_OnlyWhenExposeIsEnabled()
    {
        var ctx = new AuthTestContext(exposeCode: true);

        var result = await ctx.Service.RequestOtpAsync(AuthTestContext.Phone, None);

        Assert.Equal(ctx.Sms.LastCode, result.DevCode);
    }

    [Fact]
    public async Task RequestOtp_RejectsInvalidPhone()
    {
        var ctx = new AuthTestContext();

        await Assert.ThrowsAsync<DomainException>(() => ctx.Service.RequestOtpAsync("05321234567", None));
        Assert.Empty(ctx.Sms.Sent);
    }

    [Fact]
    public async Task RequestOtp_WithinCooldown_IsRejectedWithRetryTime()
    {
        var ctx = new AuthTestContext();
        await ctx.RequestCodeAsync();
        ctx.Clock.Advance(TimeSpan.FromSeconds(30));

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RequestOtpAsync(AuthTestContext.Phone, None));

        Assert.Equal(AppErrorCode.TooManyRequests, ex.Code);
        Assert.Equal(TestData.Now.AddSeconds(60), ex.RetryAt);
        Assert.Single(ctx.Sms.Sent);
    }

    [Fact]
    public async Task RequestOtp_AfterCooldown_SendsNewCode()
    {
        var ctx = new AuthTestContext();
        var first = await ctx.RequestCodeAsync();
        ctx.Clock.Advance(TimeSpan.FromSeconds(61));

        var second = await ctx.RequestCodeAsync();

        Assert.NotEqual(first, second);
        Assert.Equal(2, ctx.Otps.Items.Count);
    }

    [Fact]
    public async Task RequestOtp_WhileLocked_IsRejected()
    {
        var ctx = new AuthTestContext();
        await LockAsync(ctx);
        ctx.Clock.Advance(TimeSpan.FromMinutes(5));

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RequestOtpAsync(AuthTestContext.Phone, None));

        Assert.Equal(AppErrorCode.Locked, ex.Code);
        Assert.Equal(TestData.Now.AddMinutes(10), ex.RetryAt);
    }

    [Fact]
    public async Task RequestOtp_AfterLockEnds_SendsNewCode()
    {
        var ctx = new AuthTestContext();
        await LockAsync(ctx);
        ctx.Clock.Advance(TimeSpan.FromMinutes(11));

        var code = await ctx.RequestCodeAsync();
        var result = await ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None);

        Assert.Equal(VerifyOutcome.RegistrationRequired, result.Outcome);
    }

    // --- Kod doğrulama ---

    [Fact]
    public async Task Verify_NewNumber_ReturnsRegistrationToken()
    {
        var ctx = new AuthTestContext();
        var code = await ctx.RequestCodeAsync();

        var result = await ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None);

        Assert.Equal(VerifyOutcome.RegistrationRequired, result.Outcome);
        Assert.Null(result.Session);
        Assert.Equal("reg:" + AuthTestContext.Phone, result.RegistrationToken);
        Assert.Empty(ctx.Users.Items);
    }

    [Fact]
    public async Task Verify_ExistingUser_OpensSession()
    {
        var ctx = new AuthTestContext();
        var user = ctx.AddUser();
        var code = await ctx.RequestCodeAsync();

        var result = await ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None);

        Assert.Equal(VerifyOutcome.Authenticated, result.Outcome);
        Assert.Equal(user.Id, result.Session!.User.Id);
        Assert.Equal(UserStatus.PendingApproval, result.Session.User.Status);
        var stored = Assert.Single(ctx.RefreshTokens.Items);
        Assert.NotEqual(result.Session.RefreshToken, stored.TokenHash);
        Assert.Equal(TestData.Now.AddDays(30), stored.ExpiresAt);
    }

    [Fact]
    public async Task Verify_SameCodeTwice_SecondTimeIsExpired()
    {
        var ctx = new AuthTestContext();
        var code = await ctx.RequestCodeAsync();
        await ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
    }

    [Fact]
    public async Task Verify_WrongCode_ReportsRemainingAttempts_ThenLocks()
    {
        var ctx = new AuthTestContext();
        var code = await ctx.RequestCodeAsync();

        var first = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, "000000", None));
        var second = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, "000000", None));
        var third = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, "000000", None));
        var afterLock = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Validation, first.Code);
        Assert.Contains("2 deneme", first.Message, StringComparison.Ordinal);
        Assert.Contains("1 deneme", second.Message, StringComparison.Ordinal);
        Assert.Equal(AppErrorCode.Locked, third.Code);
        Assert.Equal(TestData.Now.AddMinutes(10), third.RetryAt);
        Assert.Equal(AppErrorCode.Locked, afterLock.Code);
    }

    [Fact]
    public async Task Verify_AfterFiveMinutes_IsExpired()
    {
        var ctx = new AuthTestContext();
        var code = await ctx.RequestCodeAsync();
        ctx.Clock.Advance(TimeSpan.FromMinutes(6));

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
        Assert.Contains("süresi doldu", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Verify_WithoutRequestingCode_IsRejected()
    {
        var ctx = new AuthTestContext();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, "123456", None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
    }

    [Fact]
    public async Task Verify_SuspendedUser_IsForbidden()
    {
        var ctx = new AuthTestContext();
        var user = ctx.AddUser();
        user.Activate();
        user.Suspend("Sahte belge şüphesi.");
        var code = await ctx.RequestCodeAsync();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Contains("Sahte belge şüphesi.", ex.Message, StringComparison.Ordinal);
        Assert.Empty(ctx.RefreshTokens.Items);
    }

    // --- Kayıt ---

    [Fact]
    public async Task Register_Driver_CreatesPendingAccountWithEmptyPreferences()
    {
        var ctx = new AuthTestContext();

        var session = await ctx.Service.RegisterAsync("reg:" + AuthTestContext.Phone, UserRole.Driver, None);

        var user = Assert.Single(ctx.Users.Items);
        Assert.Equal(UserRole.Driver, user.Role);
        Assert.Equal(UserStatus.PendingApproval, user.Status);
        Assert.Equal(user.Id, Assert.Single(ctx.Users.Profiles).UserId);
        Assert.Equal(user.Id, session.User.Id);
        Assert.Single(ctx.RefreshTokens.Items);
    }

    [Fact]
    public async Task Register_Shipper_HasNoDriverProfile()
    {
        var ctx = new AuthTestContext();

        await ctx.Service.RegisterAsync("reg:" + AuthTestContext.Phone, UserRole.Shipper, None);

        Assert.Empty(ctx.Users.Profiles);
    }

    [Fact]
    public async Task Register_WithInvalidTicket_IsUnauthorized()
    {
        var ctx = new AuthTestContext();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RegisterAsync("bogus", UserRole.Driver, None));

        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
    }

    [Fact]
    public async Task Register_TwiceForSameNumber_IsConflict()
    {
        var ctx = new AuthTestContext();
        ctx.AddUser();

        var ex = await Assert.ThrowsAsync<AppException>(() =>
            ctx.Service.RegisterAsync("reg:" + AuthTestContext.Phone, UserRole.Driver, None));

        Assert.Equal(AppErrorCode.Conflict, ex.Code);
    }

    [Fact]
    public async Task Register_AsAdmin_IsRejected()
    {
        var ctx = new AuthTestContext();

        await Assert.ThrowsAsync<DomainException>(() =>
            ctx.Service.RegisterAsync("reg:" + AuthTestContext.Phone, UserRole.Admin, None));
    }

    // --- Oturum yenileme ve çıkış ---

    [Fact]
    public async Task Refresh_RotatesToken()
    {
        var ctx = new AuthTestContext();
        ctx.AddUser();
        var session = await ctx.LoginAsync();
        ctx.Clock.Advance(TimeSpan.FromMinutes(20));

        var renewed = await ctx.Service.RefreshAsync(session.RefreshToken, None);

        Assert.NotEqual(session.RefreshToken, renewed.RefreshToken);
        Assert.Equal(2, ctx.RefreshTokens.Items.Count);
        Assert.NotNull(ctx.RefreshTokens.Items[0].RevokedAt);
        Assert.Null(ctx.RefreshTokens.Items[1].RevokedAt);
    }

    [Fact]
    public async Task Refresh_ReusingOldToken_ClosesAllSessions()
    {
        var ctx = new AuthTestContext();
        ctx.AddUser();
        var session = await ctx.LoginAsync();
        await ctx.Service.RefreshAsync(session.RefreshToken, None);

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(session.RefreshToken, None));

        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
        Assert.All(ctx.RefreshTokens.Items, token => Assert.NotNull(token.RevokedAt));
    }

    [Fact]
    public async Task Refresh_ExpiredToken_IsUnauthorized()
    {
        var ctx = new AuthTestContext();
        ctx.AddUser();
        var session = await ctx.LoginAsync();
        ctx.Clock.Advance(TimeSpan.FromDays(31));

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(session.RefreshToken, None));

        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
    }

    [Theory]
    [InlineData("unknown")]
    [InlineData(null)]
    public async Task Refresh_UnknownToken_IsUnauthorized(string? token)
    {
        var ctx = new AuthTestContext();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(token!, None));

        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
    }

    [Fact]
    public async Task Refresh_SuspendedUser_IsUnauthorized()
    {
        var ctx = new AuthTestContext();
        var user = ctx.AddUser();
        user.Activate();
        var session = await ctx.LoginAsync();
        user.Suspend("Şikâyet inceleniyor.");

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(session.RefreshToken, None));

        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
        Assert.NotNull(Assert.Single(ctx.RefreshTokens.Items).RevokedAt);
    }

    [Fact]
    public async Task Logout_RevokesToken_AndIsIdempotent()
    {
        var ctx = new AuthTestContext();
        ctx.AddUser();
        var session = await ctx.LoginAsync();

        await ctx.Service.LogoutAsync(session.RefreshToken, None);
        await ctx.Service.LogoutAsync(session.RefreshToken, None);
        await ctx.Service.LogoutAsync("unknown", None);

        Assert.NotNull(Assert.Single(ctx.RefreshTokens.Items).RevokedAt);
        await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(session.RefreshToken, None));
    }

    [Fact]
    public async Task GetCurrentUser_ReturnsFreshStatus()
    {
        var ctx = new AuthTestContext();
        var user = ctx.AddUser();
        user.Activate();

        var info = await ctx.Service.GetCurrentUserAsync(user.Id, None);

        Assert.Equal(UserStatus.Active, info.Status);
    }

    [Fact]
    public async Task GetCurrentUser_Unknown_IsNotFound()
    {
        var ctx = new AuthTestContext();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.GetCurrentUserAsync(Guid.NewGuid(), None));

        Assert.Equal(AppErrorCode.NotFound, ex.Code);
    }

    private static async Task LockAsync(AuthTestContext ctx)
    {
        await ctx.RequestCodeAsync();
        for (var i = 0; i < 3; i++)
        {
            await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, "000000", None));
        }
    }
}
