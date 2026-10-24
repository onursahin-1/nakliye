using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.IntegrationTests;

/// <summary>UC-07 uç noktaları gerçek veritabanı, JWT ve hata eşlemesiyle (test planı TC-06).</summary>
public sealed class AuthEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task NewDriver_CanRegister_SeeStatus_Refresh_AndLogout()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();

        var verify = await RequestAndVerifyAsync(client, phone);
        Assert.Equal("registrationRequired", verify.GetProperty("outcome").GetString());

        var register = await PostAsync(client, "/auth/register", new
        {
            registrationToken = verify.GetProperty("registrationToken").GetString(),
            role = "driver",
        });
        Assert.Equal(HttpStatusCode.OK, register.StatusCode);
        var session = await ReadAsync(register);
        Assert.Equal("pendingApproval", session.GetProperty("user").GetProperty("status").GetString());

        var me = await GetMeAsync(client, session.GetProperty("accessToken").GetString()!);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        var meBody = await ReadAsync(me);
        Assert.Equal(phone, meBody.GetProperty("phone").GetString());
        Assert.Equal("driver", meBody.GetProperty("role").GetString());

        var refresh = await PostAsync(client, "/auth/refresh", new { refreshToken = session.GetProperty("refreshToken").GetString() });
        Assert.Equal(HttpStatusCode.OK, refresh.StatusCode);
        var renewed = await ReadAsync(refresh);

        var logout = await PostAsync(client, "/auth/logout", new { refreshToken = renewed.GetProperty("refreshToken").GetString() });
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);

        var afterLogout = await PostAsync(client, "/auth/refresh", new { refreshToken = renewed.GetProperty("refreshToken").GetString() });
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);

        await AssertDriverProfileCreatedAsync(phone);
    }

    [Fact]
    public async Task ExistingUser_GetsSessionDirectly()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        await RegisterAsync(client, phone, "shipper");

        var verify = await RequestAndVerifyAsync(client, phone);

        Assert.Equal("authenticated", verify.GetProperty("outcome").GetString());
        Assert.Equal("shipper", verify.GetProperty("session").GetProperty("user").GetProperty("role").GetString());
    }

    [Fact]
    public async Task Me_WithoutToken_IsUnauthorized()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync(new Uri("/me", UriKind.Relative));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task RegistrationTicket_CannotBeUsedAsAccessToken()
    {
        using var client = factory.CreateClient();
        var verify = await RequestAndVerifyAsync(client, Seed.RandomPhone());

        var response = await GetMeAsync(client, verify.GetProperty("registrationToken").GetString()!);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ThreeWrongCodes_LockTheNumber()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        await PostAsync(client, "/auth/otp", new { phone });

        var first = await PostAsync(client, "/auth/otp/verify", new { phone, code = "000000" });
        await PostAsync(client, "/auth/otp/verify", new { phone, code = "000000" });
        var third = await PostAsync(client, "/auth/otp/verify", new { phone, code = "000000" });
        var newCode = await PostAsync(client, "/auth/otp", new { phone });

        Assert.Equal(HttpStatusCode.BadRequest, first.StatusCode);
        Assert.Equal("validation", (await ReadAsync(first)).GetProperty("code").GetString());
        Assert.Equal(HttpStatusCode.Locked, third.StatusCode);
        Assert.True(third.Headers.RetryAfter?.Delta > TimeSpan.FromMinutes(9));
        Assert.Equal(HttpStatusCode.Locked, newCode.StatusCode);
    }

    [Fact]
    public async Task CodeIsStoredOnlyAsHash()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        await PostAsync(client, "/auth/otp", new { phone });
        var code = factory.Sms.LastCodeFor(phone);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await db.OtpChallenges.SingleAsync(otp => otp.Phone == phone);

        Assert.Equal(64, stored.CodeHash.Length);
        Assert.DoesNotContain(code, stored.CodeHash, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ResendWithinCooldown_Returns429WithRetryAfter()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        await PostAsync(client, "/auth/otp", new { phone });

        var again = await PostAsync(client, "/auth/otp", new { phone });

        Assert.Equal(HttpStatusCode.TooManyRequests, again.StatusCode);
        Assert.Equal("too_many_requests", (await ReadAsync(again)).GetProperty("code").GetString());
        Assert.NotNull(again.Headers.RetryAfter);
    }

    [Theory]
    [InlineData("05321234567")]
    [InlineData("+90212123456")]
    public async Task InvalidPhone_ReturnsProblemDetails(string phone)
    {
        using var client = factory.CreateClient();

        var response = await PostAsync(client, "/auth/otp", new { phone });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("+905", (await ReadAsync(response)).GetProperty("detail").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task AdminRole_CannotBeChosenAtRegistration()
    {
        using var client = factory.CreateClient();
        var verify = await RequestAndVerifyAsync(client, Seed.RandomPhone());

        var response = await PostAsync(client, "/auth/register", new
        {
            registrationToken = verify.GetProperty("registrationToken").GetString(),
            role = "admin",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task OtpEndpoints_AreRateLimitedPerIp()
    {
        using var limited = factory.WithWebHostBuilder(builder => builder.UseSetting("Auth:OtpRequestsPerMinute", "2"));
        using var client = limited.CreateClient();

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 3; i++)
        {
            statuses.Add((await PostAsync(client, "/auth/otp", new { phone = "invalid" })).StatusCode);
        }

        Assert.Equal([HttpStatusCode.BadRequest, HttpStatusCode.BadRequest, HttpStatusCode.TooManyRequests], statuses);
    }

    private async Task<JsonElement> RequestAndVerifyAsync(HttpClient client, string phone)
    {
        var otp = await PostAsync(client, "/auth/otp", new { phone });
        Assert.Equal(HttpStatusCode.OK, otp.StatusCode);

        var verify = await PostAsync(client, "/auth/otp/verify", new { phone, code = factory.Sms.LastCodeFor(phone) });
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        return await ReadAsync(verify);
    }

    private async Task RegisterAsync(HttpClient client, string phone, string role)
    {
        var verify = await RequestAndVerifyAsync(client, phone);
        var response = await PostAsync(client, "/auth/register", new
        {
            registrationToken = verify.GetProperty("registrationToken").GetString(),
            role,
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        // Aynı numarayla hemen yeni kod isteyebilmek için bekleme süresini atla.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.ExecuteSqlAsync($"UPDATE otp_challenges SET created_at = created_at - interval '2 minutes' WHERE phone = {phone}");
    }

    private async Task AssertDriverProfileCreatedAsync(string phone)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Phone == phone);
        Assert.Equal(UserRole.Driver, user.Role);
        Assert.True(await db.DriverProfiles.AnyAsync(p => p.UserId == user.Id));
    }

    private static Task<HttpResponseMessage> PostAsync(HttpClient client, string path, object body) =>
        client.PostAsJsonAsync(new Uri(path, UriKind.Relative), body);

    private static async Task<HttpResponseMessage> GetMeAsync(HttpClient client, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri("/me", UriKind.Relative));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await client.SendAsync(request);
    }

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }
}
