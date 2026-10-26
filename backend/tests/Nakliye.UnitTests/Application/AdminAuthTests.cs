using Nakliye.Application.Common;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-08 ön koşulu: yönetim paneline giriş ve yönetici oturumunun süresi.</summary>
public sealed class AdminAuthTests
{
    private static readonly CancellationToken None = CancellationToken.None;

    private static User AddAdmin(AuthTestContext ctx)
    {
        var admin = User.CreateAdmin(AuthTestContext.Phone, ctx.Clock.UtcNow);
        ctx.Users.Add(admin);
        return admin;
    }

    [Fact]
    public async Task Admin_LogsIntoPanel_WithTwelveHourSession()
    {
        var ctx = new AuthTestContext();
        AddAdmin(ctx);
        var code = await ctx.RequestCodeAsync();

        var session = await ctx.Service.VerifyAdminOtpAsync(AuthTestContext.Phone, code, None);

        Assert.Equal(UserRole.Admin, session.User.Role);
        var token = Assert.Single(ctx.RefreshTokens.Items);
        Assert.Equal(TestData.Now.AddHours(12), token.ExpiresAt);
    }

    [Fact]
    public async Task AdminSession_IsNotExtendedByRefresh()
    {
        var ctx = new AuthTestContext();
        AddAdmin(ctx);
        var session = await ctx.Service.VerifyAdminOtpAsync(AuthTestContext.Phone, await ctx.RequestCodeAsync(), None);
        ctx.Clock.Advance(TimeSpan.FromHours(10));

        var renewed = await ctx.Service.RefreshAsync(session.RefreshToken, None);
        ctx.Clock.Advance(TimeSpan.FromHours(2));

        Assert.Equal(TestData.Now.AddHours(12), ctx.RefreshTokens.Items[^1].ExpiresAt);
        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.RefreshAsync(renewed.RefreshToken, None));
        Assert.Equal(AppErrorCode.Unauthorized, ex.Code);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task NonAdminOrUnknownNumber_CannotEnterPanel(bool registered)
    {
        var ctx = new AuthTestContext();
        if (registered)
        {
            ctx.AddUser(UserRole.Driver);
        }

        var code = await ctx.RequestCodeAsync();
        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyAdminOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Equal("Bu numaranın yönetim paneline erişimi yok.", ex.Message);
        Assert.Empty(ctx.RefreshTokens.Items);
    }

    [Fact]
    public async Task AdminPanel_WrongCode_CountsAsFailedAttempt()
    {
        var ctx = new AuthTestContext();
        AddAdmin(ctx);
        await ctx.RequestCodeAsync();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyAdminOtpAsync(AuthTestContext.Phone, "000000", None));

        Assert.Equal(AppErrorCode.Validation, ex.Code);
        Assert.Equal(1, Assert.Single(ctx.Otps.Items).AttemptCount);
    }

    [Fact]
    public async Task Admin_CannotUseMobileLogin()
    {
        var ctx = new AuthTestContext();
        AddAdmin(ctx);
        var code = await ctx.RequestCodeAsync();

        var ex = await Assert.ThrowsAsync<AppException>(() => ctx.Service.VerifyOtpAsync(AuthTestContext.Phone, code, None));

        Assert.Equal(AppErrorCode.Forbidden, ex.Code);
        Assert.Empty(ctx.RefreshTokens.Items);
    }
}
