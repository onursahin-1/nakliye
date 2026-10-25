using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Infrastructure.Storage;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-07 adım 5–7: belge yükleme gerçek veritabanı, gerçek S3 deposu ve şifrelemeyle.</summary>
public sealed class OnboardingEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, .. "ehliyet-on-yuz"u8.ToArray()];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. "ehliyet-arka-yuz"u8.ToArray()];
    private static readonly byte[] Pdf = "%PDF-1.7 SRC belgesi"u8.ToArray();
    private static readonly string NextYear = DateTime.UtcNow.AddYears(1).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

    [Fact]
    public async Task Driver_CompletesProfileAndDocuments_ThenSubmits()
    {
        using var client = await SignUpAsync(factory, "driver");

        var initial = await ReadAsync(await client.GetAsync(Url("/me/onboarding")));
        Assert.Equal(["fullName", "driverLicense", "src"], Strings(initial.GetProperty("missing")));

        await ReadAsync(await client.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Mehmet Kaya" }));
        var license = await UploadAsync(client, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.png", Png));
        Assert.Equal(HttpStatusCode.OK, license.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(client, "src", null, ("src.pdf", Pdf))).StatusCode);

        var ready = await ReadAsync(await client.GetAsync(Url("/me/onboarding")));
        Assert.True(ready.GetProperty("canSubmit").GetBoolean());
        Assert.Equal("pending", ready.GetProperty("documents")[0].GetProperty("current").GetProperty("status").GetString());

        var submitted = await ReadAsync(await client.PostAsync(Url("/me/submit"), null));
        Assert.NotEqual(JsonValueKind.Null, submitted.GetProperty("user").GetProperty("submittedAt").ValueKind);
        Assert.False(submitted.GetProperty("canEdit").GetBoolean());

        var afterSubmit = await UploadAsync(client, "adr", NextYear, ("adr.pdf", Pdf));
        Assert.Equal(HttpStatusCode.Conflict, afterSubmit.StatusCode);
    }

    [Fact]
    public async Task Files_AreEncryptedInStorage_AndReturnedDecryptedToTheOwner()
    {
        using var client = await SignUpAsync(factory, "driver");
        var document = await ReadAsync(await UploadAsync(client, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.png", Png)));
        var id = document.GetProperty("id").GetString();

        var back = await client.GetAsync(Url($"/me/documents/{id}/files/1"));
        Assert.Equal(HttpStatusCode.OK, back.StatusCode);
        Assert.Equal("image/png", back.Content.Headers.ContentType?.MediaType);
        Assert.Equal("no-store", back.Headers.CacheControl?.ToString());
        Assert.Equal(Png, await back.Content.ReadAsByteArrayAsync());

        // Depodaki ham nesne şifreli olmalı: düz metin parçası içinde geçmez.
        var raw = await ReadRawFromStorageAsync(Guid.Parse(id!), index: 1);
        Assert.NotEqual(Png.Length, raw.Length);
        Assert.DoesNotContain("ehliyet-arka-yuz", System.Text.Encoding.UTF8.GetString(raw), StringComparison.Ordinal);
    }

    [Fact]
    public async Task OtherUsers_CannotReadSomeoneElsesFile()
    {
        using var owner = await SignUpAsync(factory, "driver");
        using var stranger = await SignUpAsync(factory, "driver");
        var document = await ReadAsync(await UploadAsync(owner, "src", null, ("src.pdf", Pdf)));

        var response = await stranger.GetAsync(Url($"/me/documents/{document.GetProperty("id").GetString()}/files/0"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task FileThatIsNotImageOrPdf_IsRejected()
    {
        using var client = await SignUpAsync(factory, "driver");

        var response = await UploadAsync(client, "src", null, ("ehliyet.jpg", [0x4D, 0x5A, 0x90, 0x00]));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("JPEG, PNG veya PDF", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task DriverLicense_WithOneFile_IsRejected()
    {
        using var client = await SignUpAsync(factory, "driver");

        var response = await UploadAsync(client, "driverLicense", NextYear, ("on.jpg", Jpeg));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Reupload_ReplacesDocument()
    {
        using var client = await SignUpAsync(factory, "driver");
        var first = await ReadAsync(await UploadAsync(client, "src", null, ("src.pdf", Pdf)));

        var second = await ReadAsync(await UploadAsync(client, "src", NextYear, ("src.jpg", Jpeg)));
        var view = await ReadAsync(await client.GetAsync(Url("/me/onboarding")));

        var src = view.GetProperty("documents")[1].GetProperty("current");
        Assert.Equal(second.GetProperty("id").GetString(), src.GetProperty("id").GetString());
        Assert.NotEqual(first.GetProperty("id").GetString(), src.GetProperty("id").GetString());
        Assert.Equal(NextYear, src.GetProperty("validUntil").GetString());
    }

    [Fact]
    public async Task Shipper_SavesCompany_AndTaxNumberMustBeUnique()
    {
        using var first = await SignUpAsync(factory, "shipper");
        using var second = await SignUpAsync(factory, "shipper");
        var taxNumber = Random.Shared.NextInt64(1_000_000_000, 9_999_999_999).ToString(System.Globalization.CultureInfo.InvariantCulture);

        var saved = await ReadAsync(await first.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Ayşe Demir", companyName = "Uludağ Gıda A.Ş.", taxNumber }));
        var duplicate = await second.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Ali Veli", companyName = "Başka Firma", taxNumber });

        Assert.Equal("Uludağ Gıda A.Ş.", saved.GetProperty("company").GetProperty("name").GetString());
        Assert.Equal(["taxCertificate"], Strings(saved.GetProperty("missing")));
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task StorageOutage_ReturnsClear503Quickly_AndMarksApiNotReady()
    {
        using var broken = factory.WithWebHostBuilder(builder => builder.UseSetting("Storage:ServiceUrl", "http://127.0.0.1:1"));
        using var client = broken.CreateClient();
        var phone = Seed.RandomPhone();
        await client.PostAsJsonAsync(Url("/auth/otp"), new { phone });
        var verify = await ReadAsync(await client.PostAsJsonAsync(Url("/auth/otp/verify"), new { phone, code = factory.Sms.LastCodeFor(phone) }));
        var session = await ReadAsync(await client.PostAsJsonAsync(Url("/auth/register"), new
        {
            registrationToken = verify.GetProperty("registrationToken").GetString(),
            role = "driver",
        }));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());

        var started = System.Diagnostics.Stopwatch.StartNew();
        var upload = await UploadAsync(client, "src", null, ("src.pdf", Pdf));
        started.Stop();

        Assert.Equal(HttpStatusCode.ServiceUnavailable, upload.StatusCode);
        Assert.Contains("Dosya deposuna", await upload.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.True(started.Elapsed < TimeSpan.FromSeconds(30), $"Yanıt {started.Elapsed} sürdü");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync(Url("/health/ready"))).StatusCode);
    }

    [Fact]
    public async Task Onboarding_RequiresSession()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync(Url("/me/onboarding"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, string type, string? validUntil, params (string Name, byte[] Bytes)[] files)
    {
        using var form = new MultipartFormDataContent();
        if (validUntil is not null)
        {
            form.Add(new StringContent(validUntil), "validUntil");
        }

        foreach (var (name, bytes) in files)
        {
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            form.Add(content, "files", name);
        }

        return await client.PostAsync(Url($"/me/documents/{type}"), form);
    }

    private async Task<byte[]> ReadRawFromStorageAsync(Guid documentId, int index)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Nakliye.Infrastructure.Persistence.AppDbContext>();
        var document = db.Documents.Single(d => d.Id == documentId);
        var raw = scope.ServiceProvider.GetRequiredService<S3FileStorage>();
        return await raw.ReadAsync(document.Files.Single(f => f.Index == index).FileKey, CancellationToken.None);
    }

    private static string[] Strings(JsonElement array) => array.EnumerateArray().Select(e => e.GetString()!).ToArray();
}
