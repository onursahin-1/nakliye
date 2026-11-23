using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Infrastructure.Persistence;
using Nakliye.Infrastructure.Storage;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>Yönetici hesap işlemleri gerçek veritabanı ve dosya deposuyla (test planı TC-14).</summary>
public sealed class AdminAccountEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Pdf = "%PDF-1.7 SRC belgesi"u8.ToArray();

    [Fact]
    public async Task SuspendedUser_CannotSignIn_UntilReactivated()
    {
        using var driver = await SignUpAsync(factory, "driver");
        var (id, phone) = await WhoAsync(driver);
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Hasan Kaya" }));
        using var admin = await SignInAdminAsync(factory);

        var suspended = await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/users/{id}/suspend"), new { reason = "Sahte belge şüphesi." }));
        Assert.Equal("suspended", suspended.GetProperty("status").GetString());
        Assert.Equal("suspended", suspended.GetProperty("history")[0].GetProperty("kind").GetString());

        // Elindeki erişim token'ı süresi dolmadan da hemen geçersiz olur.
        Assert.Equal(HttpStatusCode.Unauthorized, (await driver.GetAsync(Url("/me"))).StatusCode);

        var blocked = await VerifyAsync(phone);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("Sahte belge şüphesi.", await blocked.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        await ReadAsync(await admin.PostAsync(Url($"/admin/users/{id}/reactivate"), null));
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(phone)).StatusCode);
    }

    [Fact]
    public async Task DeletedUser_LosesPersonalDataAndFiles_AndTheNumberCanRegisterAgain()
    {
        using var driver = await SignUpAsync(factory, "driver");
        var (id, phone) = await WhoAsync(driver);
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Hasan Kaya" }));
        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(driver, "src", null, ("src.pdf", Pdf))).StatusCode);
        var fileKey = await SingleFileKeyAsync(Guid.Parse(id));
        using var admin = await SignInAdminAsync(factory);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync(Url($"/admin/users/{id}/delete"), new { reason = "KVKK silme talebi." })).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(Url($"/admin/users/{id}"))).StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Id == Guid.Parse(id));
            Assert.Null(user.FullName);
            Assert.DoesNotContain(phone[3..], user.Phone, StringComparison.Ordinal);
            Assert.False(await db.Documents.AnyAsync(d => d.UserId == user.Id));
            var raw = scope.ServiceProvider.GetRequiredService<S3FileStorage>();
            await Assert.ThrowsAsync<FileNotFoundException>(() => raw.ReadAsync(fileKey, CancellationToken.None));
        }

        var again = await ReadAsync(await VerifyAsync(phone));
        Assert.Equal("registrationRequired", again.GetProperty("outcome").GetString());
    }

    [Fact]
    public async Task AdminAddedFromPanel_CanSignIn_AndDuplicatesAreRefused()
    {
        using var admin = await SignInAdminAsync(factory);
        var phone = Seed.RandomPhone();

        var added = await ReadAsync(await admin.PostAsJsonAsync(Url("/admin/admins"), new { phone }));
        var duplicate = await admin.PostAsJsonAsync(Url("/admin/admins"), new { phone });

        Assert.Equal("admin", added.GetProperty("role").GetString());
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        using var client = factory.CreateClient();
        await client.PostAsJsonAsync(Url("/auth/otp"), new { phone });
        var session = await client.PostAsJsonAsync(Url("/admin/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) });
        Assert.Equal(HttpStatusCode.OK, session.StatusCode);
    }

    /// <summary>
    /// H19: Türkçe harfler. Postgres ILIKE "I"yı "i"ye çevirir, "ı"ya değil; "ışık" yazan yönetici "Işık"ı bulamıyordu.
    /// Arama artık ı/İ/I, ş, ğ, ü, ö, ç harflerini katlar: Türkçe klavyesiz yazım ("isik caglar") da bulur.
    /// </summary>
    [Fact]
    public async Task UserList_Search_FoldsTurkishLetters()
    {
        using var shipper = await SignUpAsync(factory, "shipper");
        var suffix = string.Concat(Guid.NewGuid().ToString("N").Where(char.IsAsciiLetter).Take(5)).PadRight(5, 'k');
        var company = $"IŞIK ÇAĞLAR Gıda {suffix}";
        await ReadAsync(await shipper.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Işıl Şahin", companyName = company, taxNumber = Seed.RandomTaxNumber() }));
        using var admin = await SignInAdminAsync(factory);

        foreach (var query in new[] { $"ışık çağlar gıda {suffix}", $"isik caglar gida {suffix}", $"IŞIK ÇAĞLAR GIDA {suffix.ToUpperInvariant()}", $"ışık ÇAĞLAR GIDA {suffix}" })
        {
            var found = await ReadAsync(await admin.GetAsync(Url($"/admin/users?q={Uri.EscapeDataString(query)}&role=shipper")));
            Assert.True(found.GetProperty("total").GetInt32() == 1, $"\"{query}\" bulunamadı");
        }

        var byName = await ReadAsync(await admin.GetAsync(Url($"/admin/users?q={Uri.EscapeDataString("işıl sahin")}&role=shipper")));
        Assert.Contains(byName.GetProperty("items").EnumerateArray(), item => item.GetProperty("companyName").GetString() == company);
    }

    [Fact]
    public async Task UserList_SearchesAndFilters_AndIsClosedToOthers()
    {
        using var shipper = await SignUpAsync(factory, "shipper");
        var company = "Arama Testi " + Guid.NewGuid().ToString("N")[..6];
        await ReadAsync(await shipper.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Selin Aydın", companyName = company, taxNumber = Seed.RandomTaxNumber() }));
        using var admin = await SignInAdminAsync(factory);

        var found = await ReadAsync(await admin.GetAsync(Url($"/admin/users?q={Uri.EscapeDataString(company.ToUpperInvariant())}&role=shipper")));
        var none = await ReadAsync(await admin.GetAsync(Url($"/admin/users?q={Uri.EscapeDataString(company)}&status=suspended")));

        Assert.Equal(1, found.GetProperty("total").GetInt32());
        Assert.Equal(company, found.GetProperty("items")[0].GetProperty("companyName").GetString());
        Assert.Equal(0, none.GetProperty("total").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.GetAsync(Url("/admin/users?status=bilinmeyen"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await shipper.GetAsync(Url("/admin/users"))).StatusCode);
    }

    private async Task<HttpResponseMessage> VerifyAsync(string phone)
    {
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(Url("/auth/otp"), new { phone })).StatusCode);
        return await client.PostAsJsonAsync(Url("/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) });
    }

    private static async Task<(string Id, string Phone)> WhoAsync(HttpClient client)
    {
        var me = await ReadAsync(await client.GetAsync(Url("/me")));
        return (me.GetProperty("id").GetString()!, me.GetProperty("phone").GetString()!);
    }

    private async Task<string> SingleFileKeyAsync(Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var document = await db.Documents.SingleAsync(d => d.UserId == userId);
        return document.Files.Single().FileKey;
    }
}
