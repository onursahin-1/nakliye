using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-08: yönetici girişi, onay kuyruğu, belge görüntüleme ve karar (gerçek veritabanı ve depo ile; test planı TC-12, TC-13).</summary>
public sealed class AdminEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, .. "ehliyet-on-yuz"u8.ToArray()];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. "ehliyet-arka-yuz"u8.ToArray()];
    private static readonly byte[] Pdf = "%PDF-1.7 SRC belgesi"u8.ToArray();
    private static readonly string NextYear = DateTime.UtcNow.AddYears(1).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

    [Fact]
    public async Task Admin_ReviewsDocuments_AndApprovingEverything_ActivatesDriver()
    {
        using var driver = await SubmittedDriverAsync();
        var driverId = await UserIdAsync(driver);
        using var admin = await SignInAdminAsync(factory);

        var queue = await ReadAsync(await admin.GetAsync(Url("/admin/applications")));
        var entry = queue.EnumerateArray().Single(a => a.GetProperty("userId").GetString() == driverId);
        Assert.Equal("driver", entry.GetProperty("role").GetString());
        Assert.Equal(["driverLicense", "src"], Strings(entry.GetProperty("pendingDocuments")));
        Assert.False(entry.GetProperty("resubmitted").GetBoolean());

        var detail = await ReadAsync(await admin.GetAsync(Url($"/admin/applications/{driverId}")));
        Assert.True(detail.GetProperty("underReview").GetBoolean());
        var license = detail.GetProperty("documents")[0];
        Assert.Equal(2, license.GetProperty("files").GetArrayLength());

        var back = await admin.GetAsync(Url($"/admin/documents/{license.GetProperty("id").GetString()}/files/1"));
        Assert.Equal("image/png", back.Content.Headers.ContentType?.MediaType);
        Assert.Equal("no-store", back.Headers.CacheControl?.ToString());
        Assert.Equal(Png, await back.Content.ReadAsByteArrayAsync());

        var result = await ReadAsync(await DecideAsync(admin, driverId, ("driverLicense", true, null), ("src", true, null)));
        Assert.Equal("active", result.GetProperty("status").GetString());

        var me = await ReadAsync(await driver.GetAsync(Url("/me")));
        Assert.Equal("active", me.GetProperty("status").GetString());
        var after = await ReadAsync(await admin.GetAsync(Url("/admin/applications")));
        Assert.DoesNotContain(after.EnumerateArray(), a => a.GetProperty("userId").GetString() == driverId);
    }

    [Fact]
    public async Task Rejection_ShowsReasonToUser_AndResubmissionComesBackWithHistory()
    {
        using var driver = await SubmittedDriverAsync();
        var driverId = await UserIdAsync(driver);
        using var admin = await SignInAdminAsync(factory);

        var rejected = await ReadAsync(await DecideAsync(admin, driverId, ("driverLicense", true, null), ("src", false, "Fotoğraf bulanık, belge numarası okunmuyor.")));
        Assert.Equal("rejected", rejected.GetProperty("status").GetString());

        // Kullanıcı ret gerekçesini görür ve yalnızca SRC'yi yeniler.
        var view = await ReadAsync(await driver.GetAsync(Url("/me/onboarding")));
        Assert.True(view.GetProperty("canEdit").GetBoolean());
        Assert.Equal(["src"], Strings(view.GetProperty("missing")));
        var src = view.GetProperty("documents")[1].GetProperty("current");
        Assert.Equal("Fotoğraf bulanık, belge numarası okunmuyor.", src.GetProperty("rejectionReason").GetString());
        Assert.Equal("approved", view.GetProperty("documents")[0].GetProperty("current").GetProperty("status").GetString());

        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(driver, "src", null, ("src.jpg", Jpeg))).StatusCode);
        await ReadAsync(await driver.PostAsync(Url("/me/submit"), null));

        var queue = await ReadAsync(await admin.GetAsync(Url("/admin/applications")));
        var entry = queue.EnumerateArray().Single(a => a.GetProperty("userId").GetString() == driverId);
        Assert.True(entry.GetProperty("resubmitted").GetBoolean());
        Assert.Equal(["src"], Strings(entry.GetProperty("pendingDocuments")));

        var detail = await ReadAsync(await admin.GetAsync(Url($"/admin/applications/{driverId}")));
        var history = detail.GetProperty("history");
        Assert.Equal(2, history.GetArrayLength());
        Assert.Contains(history.EnumerateArray(), h => h.GetProperty("adminPhone").GetString() == ApiFactory.AdminPhone);

        var approved = await ReadAsync(await DecideAsync(admin, driverId, ("src", true, null)));
        Assert.Equal("active", approved.GetProperty("status").GetString());
    }

    [Fact]
    public async Task DecidingTwice_IsConflict_AndIncompleteDecisionIsBadRequest()
    {
        using var driver = await SubmittedDriverAsync();
        var driverId = await UserIdAsync(driver);
        using var admin = await SignInAdminAsync(factory);

        var incomplete = await DecideAsync(admin, driverId, ("src", true, null));
        Assert.Equal(HttpStatusCode.BadRequest, incomplete.StatusCode);

        await ReadAsync(await DecideAsync(admin, driverId, ("driverLicense", true, null), ("src", true, null)));
        var second = await DecideAsync(admin, driverId, ("driverLicense", true, null), ("src", true, null));

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Contains("başka bir yönetici", await second.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task AdminEndpoints_AreClosedToOtherRoles()
    {
        using var driver = await SignUpAsync(factory, "driver");
        using var anonymous = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Forbidden, (await driver.GetAsync(Url("/admin/applications"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(Url("/admin/applications"))).StatusCode);
    }

    [Fact]
    public async Task OnlyAdminNumbers_CanEnterPanel_AndAdminCannotUseMobileLogin()
    {
        using var client = factory.CreateClient();
        var phone = Seed.RandomPhone();
        await client.PostAsJsonAsync(Url("/auth/otp"), new { phone });

        var stranger = await client.PostAsJsonAsync(Url("/admin/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) });
        Assert.Equal(HttpStatusCode.Forbidden, stranger.StatusCode);
        Assert.Contains("yönetim paneline erişimi yok", await stranger.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        // Yönetici numarası mobil girişten oturum alamaz.
        using var admin = factory.CreateClient();
        await admin.PostAsJsonAsync(Url("/auth/otp"), new { phone = ApiFactory.AdminPhone });
        var mobile = await admin.PostAsJsonAsync(Url("/auth/otp/verify"), new { phone = ApiFactory.AdminPhone, code = factory.Sms.LastCodeFor(ApiFactory.AdminPhone) });
        Assert.Equal(HttpStatusCode.Forbidden, mobile.StatusCode);
    }

    /// <summary>Panel özeti: bugün verilen başvuru kararı sayılır; toplam, iki karar türünün toplamıdır.</summary>
    [Fact]
    public async Task Summary_CountsTodaysApplicationDecisions()
    {
        using var driver = await SubmittedDriverAsync();
        var driverId = await UserIdAsync(driver);
        using var admin = await SignInAdminAsync(factory);
        var before = await ReadAsync(await admin.GetAsync(Url("/admin/summary")));

        await ReadAsync(await DecideAsync(admin, driverId, ("driverLicense", true, null), ("src", true, null)));
        var after = await ReadAsync(await admin.GetAsync(Url("/admin/summary")));

        var today = DateOnly.FromDateTime(DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(3)).DateTime);
        Assert.Equal(today.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture), after.GetProperty("day").GetString());
        // Aynı veritabanını kullanan başka testler de karar verebilir; bu kararın en az bir artış yarattığı denenir.
        Assert.True(after.GetProperty("applicationDecisions").GetInt32() >= before.GetProperty("applicationDecisions").GetInt32() + 1);
        Assert.Equal(
            after.GetProperty("applicationDecisions").GetInt32() + after.GetProperty("disputeDecisions").GetInt32(),
            after.GetProperty("totalDecisions").GetInt32());
        Assert.True(after.GetProperty("heldInEscrow").GetDecimal() >= 0m);

        using var stranger = await SignUpAsync(factory, "shipper");
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.GetAsync(Url("/admin/summary"))).StatusCode);
    }

    private async Task<HttpClient> SubmittedDriverAsync()
    {
        var client = await SignUpAsync(factory, "driver");
        await ReadAsync(await client.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Mehmet Demir" }));
        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(client, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.png", Png))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(client, "src", null, ("src.pdf", Pdf))).StatusCode);
        await ReadAsync(await client.PostAsync(Url("/me/submit"), null));
        return client;
    }

    private static async Task<string> UserIdAsync(HttpClient client) =>
        (await ReadAsync(await client.GetAsync(Url("/me")))).GetProperty("id").GetString()!;

    private static Task<HttpResponseMessage> DecideAsync(HttpClient admin, string userId, params (string Type, bool Approve, string? Reason)[] decisions) =>
        admin.PostAsJsonAsync(
            Url($"/admin/applications/{userId}/decision"),
            new { decisions = decisions.Select(d => new { type = d.Type, approve = d.Approve, reason = d.Reason }) });

    private static string[] Strings(JsonElement array) => array.EnumerateArray().Select(e => e.GetString()!).ToArray();
}
