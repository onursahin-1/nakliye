using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Nakliye.Domain.Common;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-04 gerçek veritabanıyla: talep, onay, eşzamanlı onay (TC-03) ve yetki (R2).</summary>
public sealed partial class MatchingEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Pdf = "%PDF-1.7 vergi levhası"u8.ToArray();
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, .. "belge"u8.ToArray()];
    private static readonly string NextYear = DateTime.UtcNow.AddYears(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static readonly string[] Cargo = ["dryFood", "generalPallet"];
    private static readonly string[] Regions = ["marmara", "centralAnatolia"];
    private static readonly string[] LiquidBulk = ["liquidBulk"];

    private static string At(DateTimeOffset value) => value.ToOffset(TurkeyTime.Offset).ToString("O", CultureInfo.InvariantCulture);

    private static async Task<string> IdOfAsync(HttpClient client) =>
        (await ReadAsync(await client.GetAsync(Url("/me")))).GetProperty("id").GetString()!;

    private async Task<HttpClient> ActiveShipperAsync()
    {
        var shipper = await SignUpAsync(factory, "shipper");
        var id = await IdOfAsync(shipper);
        await ReadAsync(await shipper.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Elif Arslan", companyName = "Kuzey Lojistik Ltd. Şti.", taxNumber = Seed.RandomTaxNumber() }));
        await UploadAsync(shipper, "taxCertificate", null, ("levha.pdf", Pdf));
        await ReadAsync(await shipper.PostAsync(Url("/me/submit"), null));
        using var admin = await SignInAdminAsync(factory);
        await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new { decisions = new[] { new { type = "taxCertificate", approve = true } } }));
        return shipper;
    }

    private static async Task<(int Nilufer, int Sincan)> DistrictIdsAsync(HttpClient client)
    {
        var provinces = await ReadAsync(await client.GetAsync(Url("/places")));
        int Find(string province, string district) => provinces.EnumerateArray()
            .Single(p => p.GetProperty("name").GetString() == province)
            .GetProperty("districts").EnumerateArray()
            .Single(d => d.GetProperty("name").GetString() == district)
            .GetProperty("id").GetInt32();
        return (Find("Bursa", "Nilüfer"), Find("Ankara", "Sincan"));
    }

    /// <summary>Bursa Nilüfer → Ankara Sincan, yarın 08:00'de yükleme; UC-02 yayınlama ve UC-09 düzenleme gövdesi.</summary>
    private static async Task<object> ListingBodyAsync(
        HttpClient shipper,
        decimal freight = 18_500m,
        string cargoType = "dryFood",
        string trailer = "curtainsider",
        string? adrClass = null)
    {
        var (nilufer, sincan) = await DistrictIdsAsync(shipper);
        var today = DateTimeOffset.UtcNow.ToOffset(TurkeyTime.Offset);
        var pickup = new DateTimeOffset(today.Year, today.Month, today.Day, 8, 0, 0, TurkeyTime.Offset).AddDays(1);
        return new
        {
            pickup = new { districtId = nilufer, address = "Nilüfer OSB, Kayapa Cd. 12", pin = (object?)null, from = At(pickup), to = At(pickup.AddHours(4)) },
            delivery = new { districtId = sincan, address = "Sincan 1. OSB, Ahi Evran Cd. 5", pin = (object?)null, from = At(pickup.AddHours(21)), to = At(pickup.AddHours(30)) },
            cargo = new { cargoType, weightTons = 18, palletCount = 33, requiredTrailer = trailer, adrClass },
            freight,
        };
    }

    /// <summary>UC-09 düzenleme gövdesi: yarın 10:00'da yükleme, verilen navlunla. Yerler değişmez.</summary>
    private static object ReviseBody(decimal freight)
    {
        var today = DateTimeOffset.UtcNow.ToOffset(TurkeyTime.Offset);
        var pickup = new DateTimeOffset(today.Year, today.Month, today.Day, 10, 0, 0, TurkeyTime.Offset).AddDays(1);
        return new
        {
            pickupFrom = At(pickup),
            pickupTo = At(pickup.AddHours(4)),
            deliveryFrom = At(pickup.AddHours(21)),
            deliveryTo = At(pickup.AddHours(30)),
            cargo = new { cargoType = "dryFood", weightTons = 20, palletCount = 33, requiredTrailer = "curtainsider", adrClass = (string?)null },
            freight,
        };
    }

    private static async Task<string> PublishAsync(HttpClient shipper)
    {
        var created = await ReadAsync(await shipper.PostAsJsonAsync(Url("/listings"), await ListingBodyAsync(shipper)));
        return created.GetProperty("listing").GetProperty("id").GetString()!;
    }

    /// <summary>Onaylı şoför: tenteli dorse, kuru gıda ve paletli yük, Marmara ve İç Anadolu.</summary>
    private async Task<HttpClient> ActiveDriverAsync(string name)
    {
        var driver = await SignUpAsync(factory, "driver");
        var id = await IdOfAsync(driver);
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/profile"), new { fullName = name }));
        await UploadAsync(driver, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.jpg", Jpeg));
        await UploadAsync(driver, "src", null, ("src.jpg", Jpeg));
        await ReadAsync(await driver.PostAsync(Url("/me/submit"), null));
        using (var admin = await SignInAdminAsync(factory))
        {
            await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new
            {
                decisions = new[] { new { type = "driverLicense", approve = true }, new { type = "src", approve = true } },
            }));
        }

        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/preferences"), new
        {
            vehicle = new { plate = $"16 MK {Random.Shared.Next(1000, 9999)}", trailerType = "curtainsider", capacityTons = 26 },
            adrClasses = Array.Empty<string>(),
            cargoTypes = Cargo,
            regions = Regions,
            maxDistanceKm = 1000,
        }));
        return driver;
    }

    private static async Task<string> RequestAsync(HttpClient driver, string listingId)
    {
        var response = await driver.PostAsync(Url($"/market/listings/{listingId}/requests"), null);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await ReadAsync(response)).GetProperty("id").GetString()!;
    }

    [Fact]
    public async Task Driver_Requests_Shipper_Approves_AndBothSeeEachOthersContact()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);

        var requestsResponse = await shipper.GetAsync(Url($"/listings/{listingId}/requests"));
        var requests = await ReadAsync(requestsResponse);
        var job = await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null));
        var jobId = job.GetProperty("id").GetString()!;
        var seenByDriver = await ReadAsync(await driver.GetAsync(Url($"/jobs/{jobId}")));
        var mine = await ReadAsync(await driver.GetAsync(Url("/me/requests")));
        var market = await driver.GetAsync(Url($"/market/listings/{listingId}"));

        var listed = Assert.Single(requests.EnumerateArray());
        Assert.Equal("Mehmet Demir", listed.GetProperty("driverName").GetString());
        Assert.False(Phones.Any(await requestsResponse.Content.ReadAsStringAsync()));
        Assert.Equal("matched", job.GetProperty("status").GetString());
        Assert.Equal(17_945m, job.GetProperty("driverPayout").GetDecimal());
        Assert.StartsWith("+90", job.GetProperty("driver").GetProperty("phone").GetString(), StringComparison.Ordinal);
        Assert.StartsWith("+90", seenByDriver.GetProperty("shipper").GetProperty("phone").GetString(), StringComparison.Ordinal);
        Assert.Equal("Nilüfer OSB, Kayapa Cd. 12", seenByDriver.GetProperty("pickup").GetProperty("address").GetString());
        Assert.Equal(jobId, Assert.Single(mine.EnumerateArray()).GetProperty("jobId").GetString());
        Assert.Equal(HttpStatusCode.NotFound, market.StatusCode);
    }

    /// <summary>TC-03 API üzerinden: aynı ilan için aynı anda gelen iki onaydan yalnızca biri eşleşme oluşturur.</summary>
    [Fact]
    public async Task TwoApprovalsAtTheSameTime_OnlyOneMatchIsCreated()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var first = await ActiveDriverAsync("Mehmet Demir");
        using var second = await ActiveDriverAsync("Hasan Yıldız");
        var firstRequest = await RequestAsync(first, listingId);
        var secondRequest = await RequestAsync(second, listingId);

        var responses = await Task.WhenAll(
            shipper.PostAsync(Url($"/listings/{listingId}/requests/{firstRequest}/approve"), null),
            shipper.PostAsync(Url($"/listings/{listingId}/requests/{secondRequest}/approve"), null));
        var jobs = await ReadAsync(await shipper.GetAsync(Url("/me/jobs")));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
        Assert.Single(jobs.EnumerateArray(), j => j.GetProperty("listingId").GetString() == listingId);
    }

    /// <summary>
    /// UC-04 2a, NFR-04: iki işveren aynı şoförü aynı saatlerdeki iki ilana aynı anda onaylarsa yalnızca biri eşleşir.
    /// Şoför kilidi olmadan ikisi de "şoför boş" görüp iki iş açıyordu.
    /// </summary>
    [Fact]
    public async Task TwoShippers_ApproveTheSameDriverAtTheSameTime_OnlyOneJobIsCreated()
    {
        using var firstShipper = await ActiveShipperAsync();
        using var secondShipper = await ActiveShipperAsync();
        var firstListing = await PublishAsync(firstShipper);
        var secondListing = await PublishAsync(secondShipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var firstRequest = await RequestAsync(driver, firstListing);
        var secondRequest = await RequestAsync(driver, secondListing);

        var responses = await Task.WhenAll(
            firstShipper.PostAsync(Url($"/listings/{firstListing}/requests/{firstRequest}/approve"), null),
            secondShipper.PostAsync(Url($"/listings/{secondListing}/requests/{secondRequest}/approve"), null));
        var jobs = await ReadAsync(await driver.GetAsync(Url("/me/jobs")));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
        Assert.Single(jobs.EnumerateArray());
    }

    [Fact]
    public async Task Strangers_CannotSeeOrAnswerTheRequests_OrTheJob()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        using var stranger = await ActiveShipperAsync();
        using var otherDriver = await ActiveDriverAsync("Ali Kaya");

        var list = await stranger.GetAsync(Url($"/listings/{listingId}/requests"));
        var approve = await stranger.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null);
        var withdraw = await otherDriver.PostAsync(Url($"/me/requests/{requestId}/withdraw"), null);
        var job = await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null));
        var peek = await otherDriver.GetAsync(Url($"/jobs/{job.GetProperty("id").GetString()}"));

        Assert.Equal(HttpStatusCode.NotFound, list.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, approve.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, withdraw.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, peek.StatusCode);
    }

    [Fact]
    public async Task SecondRequestForTheSameListing_IsConflict_AndNonFittingListing_IsRefused()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        using var pendingDriver = await SignUpAsync(factory, "driver");
        await RequestAsync(driver, listingId);

        var again = await driver.PostAsync(Url($"/market/listings/{listingId}/requests"), null);
        var fromPending = await pendingDriver.PostAsync(Url($"/market/listings/{listingId}/requests"), null);
        var missing = await driver.PostAsync(Url($"/market/listings/{Guid.NewGuid()}/requests"), null);

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, fromPending.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    private static async Task<HttpResponseMessage> PostPhotoAsync(HttpClient client, string url)
    {
        using var form = new MultipartFormDataContent();
        var photo = new ByteArrayContent(Jpeg);
        photo.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");
        form.Add(photo, "photo", "foto.jpg");
        return await client.PostAsync(Url(url), form);
    }

    /// <summary>UC-05 gerçek veritabanı ve dosya deposuyla: yükleme → yol → teslim → onay; fotoğrafı yalnızca taraflar görür.</summary>
    [Fact]
    public async Task Delivery_IsConfirmed_AndThePhotoStaysBetweenTheTwoSides()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        var jobId = (await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null))).GetProperty("id").GetString()!;
        using var stranger = await ActiveShipperAsync();

        var early = await shipper.PostAsync(Url($"/jobs/{jobId}/confirm"), null);
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit"), null));
        var delivered = await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/delivered"));
        var done = await ReadAsync(await shipper.PostAsync(Url($"/jobs/{jobId}/confirm"), null));
        var eventId = delivered.GetProperty("events").EnumerateArray().Last(e => e.GetProperty("hasPhoto").GetBoolean()).GetProperty("id").GetString();
        var photo = await shipper.GetAsync(Url($"/jobs/{jobId}/events/{eventId}/photo"));
        var peek = await stranger.GetAsync(Url($"/jobs/{jobId}/events/{eventId}/photo"));

        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        Assert.Equal("delivered", delivered.GetProperty("status").GetString());
        Assert.Equal("completed", done.GetProperty("status").GetString());
        Assert.Equal(5, done.GetProperty("events").GetArrayLength());
        Assert.Equal(Jpeg, await photo.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.NotFound, peek.StatusCode);
    }

    /// <summary>
    /// UC-06 gerçek veritabanıyla: iki taraf birbirini puanlar; ikinci puan reddedilir (TC-09); yabancı göremez (R2);
    /// profil ortalaması güncellenir ve telefon numarası gösterilmez (NFR-03).
    /// </summary>
    [Fact]
    public async Task CompletedJob_IsRatedOncePerSide_AndTheProfileShowsTheAverage()
    {
        using var shipper = await ActiveShipperAsync();
        var shipperId = await IdOfAsync(shipper);
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        var jobId = (await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null))).GetProperty("id").GetString()!;
        using var stranger = await ActiveDriverAsync("Ali Kaya");

        var early = await driver.PostAsJsonAsync(Url($"/jobs/{jobId}/rating"), new { overall = 5, timeliness = 5, communication = 5, reliability = 5 });
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit"), null));
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/delivered"));
        await ReadAsync(await shipper.PostAsync(Url($"/jobs/{jobId}/confirm"), null));

        var byDriver = await ReadAsync(await driver.PostAsJsonAsync(Url($"/jobs/{jobId}/rating"), new { overall = 5, timeliness = 4, communication = 5, reliability = 5, comment = "Yük hazırdı, ödeme hızlı geldi." }));
        var again = await driver.PostAsJsonAsync(Url($"/jobs/{jobId}/rating"), new { overall = 1, timeliness = 1, communication = 1, reliability = 1 });
        var invalid = await shipper.PostAsJsonAsync(Url($"/jobs/{jobId}/rating"), new { overall = 6, timeliness = 5, communication = 5, reliability = 5 });
        var shipperBefore = await ReadAsync(await shipper.GetAsync(Url($"/jobs/{jobId}/rating")));
        var peek = await stranger.GetAsync(Url($"/jobs/{jobId}/rating"));
        var strangerRates = await stranger.PostAsJsonAsync(Url($"/jobs/{jobId}/rating"), new { overall = 1, timeliness = 1, communication = 1, reliability = 1 });
        var profileResponse = await stranger.GetAsync(Url($"/users/{shipperId}/ratings"));
        var profile = await ReadAsync(profileResponse);
        var fullResponse = await driver.GetAsync(Url($"/users/{shipperId}/profile"));
        var full = await ReadAsync(fullResponse);

        Assert.Equal(HttpStatusCode.Conflict, early.StatusCode);
        Assert.False(byDriver.GetProperty("canRate").GetBoolean());
        Assert.Equal(5, byDriver.GetProperty("given").GetProperty("overall").GetInt32());
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.True(shipperBefore.GetProperty("canRate").GetBoolean());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, shipperBefore.GetProperty("received").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, peek.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, strangerRates.StatusCode);
        Assert.Equal(5.0, profile.GetProperty("average").GetDouble());
        Assert.Equal(1, profile.GetProperty("count").GetInt32());
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", profile.GetProperty("displayName").GetString());
        Assert.Equal("Yük hazırdı, ödeme hızlı geldi.", Assert.Single(profile.GetProperty("comments").EnumerateArray()).GetProperty("comment").GetString());
        Assert.False(Phones.Any(await profileResponse.Content.ReadAsStringAsync()));

        // UC-15: tam profil; rozet, tamamlanan iş, puan, telefon yok.
        Assert.Equal(1, full.GetProperty("completedJobs").GetInt32());
        Assert.Contains(full.GetProperty("verifiedDocuments").EnumerateArray(), d => d.GetString() == "taxCertificate");
        Assert.False(full.GetProperty("isNewMember").GetBoolean());
        Assert.Equal(5.0, full.GetProperty("ratings").GetProperty("average").GetDouble());
        Assert.False(Phones.Any(await fullResponse.Content.ReadAsStringAsync()));

        // UC-06 5a: yönetici yorumu görür, gizler (profilden kalkar, puan kalır) ve geri açar; şoför bu uçlara giremez.
        using var admin = await SignInAdminAsync(factory);
        var moderationResponse = await admin.GetAsync(Url($"/admin/users/{shipperId}/ratings"));
        var moderation = Assert.Single((await ReadAsync(moderationResponse)).EnumerateArray());
        var ratingId = moderation.GetProperty("id").GetString();
        var driverTries = await driver.GetAsync(Url($"/admin/users/{shipperId}/ratings"));
        var hidden = await ReadAsync(await admin.PostAsync(Url($"/admin/ratings/{ratingId}/hide-comment"), null));
        var afterHide = await ReadAsync(await stranger.GetAsync(Url($"/users/{shipperId}/ratings")));
        var shown = await ReadAsync(await admin.PostAsync(Url($"/admin/ratings/{ratingId}/show-comment"), null));
        var afterShow = await ReadAsync(await stranger.GetAsync(Url($"/users/{shipperId}/ratings")));

        Assert.Equal("Mehmet Demir", moderation.GetProperty("raterName").GetString());
        Assert.False(Phones.Any(await moderationResponse.Content.ReadAsStringAsync()));
        Assert.Equal(HttpStatusCode.Forbidden, driverTries.StatusCode);
        Assert.True(hidden.GetProperty("commentHidden").GetBoolean());
        Assert.Empty(afterHide.GetProperty("comments").EnumerateArray());
        Assert.Equal(5.0, afterHide.GetProperty("average").GetDouble());
        Assert.False(shown.GetProperty("commentHidden").GetBoolean());
        Assert.Single(afterShow.GetProperty("comments").EnumerateArray());
    }

    /// <summary>
    /// UC-14 gerçek veritabanıyla: işveren itiraz eder, şoför fotoğrafla yanıtlar, yönetici kısmi ödemeye karar verir.
    /// Yönetici uçlarına şoför giremez (R2); para emanetten iki tarafa bölünür (R3).
    /// </summary>
    [Fact]
    public async Task Dispute_IsAnswered_AndTheAdminSplitsThePayment()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        var jobId = (await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null))).GetProperty("id").GetString()!;
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit"), null));
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/delivered"));
        await ReadAsync(await shipper.PostAsJsonAsync(Url($"/jobs/{jobId}/dispute"), new { reason = "missingOrDamaged", description = "İki palet hasarlı geldi." }));
        using var admin = await SignInAdminAsync(factory);

        var tooEarly = await admin.PostAsJsonAsync(Url($"/admin/disputes/{jobId}/decision"), new { decision = "fullPaymentToDriver", reason = "Kanıtlar incelendi, teslim tamam." });
        using var form = new MultipartFormDataContent();
        form.Add(new StringContent("Yükleme fotoğrafında paletler sağlam görünüyor."), "text");
        var photo = new ByteArrayContent(Jpeg);
        photo.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");
        form.Add(photo, "photo", "kanit.jpg");
        var answered = await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/dispute/respond"), form));
        var byDriver = await driver.GetAsync(Url("/admin/disputes"));
        var queue = await ReadAsync(await admin.GetAsync(Url("/admin/disputes")));
        var detail = await ReadAsync(await admin.GetAsync(Url($"/admin/disputes/{jobId}")));
        var answerEvent = detail.GetProperty("events").EnumerateArray().Last().GetProperty("id").GetString();
        var evidence = await admin.GetAsync(Url($"/admin/disputes/{jobId}/events/{answerEvent}/photo"));
        var done = await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/disputes/{jobId}/decision"), new { decision = "partialPayment", driverAmount = 10_000, reason = "İki palet hasarlı; şoför payının bir kısmı iade." }));
        var seenByShipper = await ReadAsync(await shipper.GetAsync(Url($"/jobs/{jobId}")));

        Assert.Equal(HttpStatusCode.Conflict, tooEarly.StatusCode);
        Assert.True(answered.GetProperty("dispute").GetProperty("responded").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, byDriver.StatusCode);
        Assert.Contains(queue.EnumerateArray(), item => item.GetProperty("jobId").GetString() == jobId && item.GetProperty("canDecide").GetBoolean());
        Assert.Equal(Jpeg, await evidence.Content.ReadAsByteArrayAsync());
        Assert.Equal("completed", done.GetProperty("status").GetString());
        Assert.Equal("completed", seenByShipper.GetProperty("status").GetString());
        var dispute = seenByShipper.GetProperty("dispute");
        Assert.Equal("partialPayment", dispute.GetProperty("decision").GetString());
        Assert.Equal(10_000m, dispute.GetProperty("driverAmount").GetDecimal());
        Assert.Equal(7_945m, dispute.GetProperty("shipperRefund").GetDecimal());
        Assert.Equal("admin", seenByShipper.GetProperty("events").EnumerateArray().Last().GetProperty("actor").GetString());
    }

    /// <summary>
    /// UC-09 gerçek veritabanıyla: işveren ilanı düzenler (bekleyen talep yeniden onaya düşer, şoför yeniden gönderir),
    /// sonra gerekçesiyle iptal eder. Başka işveren dokunamaz (R2); iptal edilmiş ilan düzenlenemez (1a).
    /// </summary>
    [Fact]
    public async Task Listing_IsRevisedAndCancelled_AndTheDriversRequestFollows()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        await RequestAsync(driver, listingId);
        using var stranger = await ActiveShipperAsync();

        var byStranger = await stranger.PutAsJsonAsync(Url($"/listings/{listingId}"), ReviseBody(30_000m));
        var revised = await ReadAsync(await shipper.PutAsJsonAsync(Url($"/listings/{listingId}"), ReviseBody(21_000m)));
        var afterRevision = await ReadAsync(await driver.GetAsync(Url("/me/requests")));
        await RequestAsync(driver, listingId);
        var cancelled = await ReadAsync(await shipper.PostAsJsonAsync(Url($"/listings/{listingId}/cancel"), new { reason = "Müşteri siparişi iptal etti." }));
        var afterCancel = await ReadAsync(await driver.GetAsync(Url("/me/requests")));
        var editCancelled = await shipper.PutAsJsonAsync(Url($"/listings/{listingId}"), ReviseBody(18_500m));
        var market = await driver.GetAsync(Url($"/market/listings/{listingId}"));
        var mine = await ReadAsync(await shipper.GetAsync(Url("/me/listings")));

        Assert.Equal(HttpStatusCode.NotFound, byStranger.StatusCode);
        Assert.Equal(21_000m, revised.GetProperty("listing").GetProperty("freight").GetDecimal());
        Assert.NotEqual(JsonValueKind.Null, revised.GetProperty("listing").GetProperty("revisedAt").ValueKind);
        Assert.Equal("superseded", Assert.Single(afterRevision.EnumerateArray()).GetProperty("status").GetString());
        Assert.Equal("cancelled", cancelled.GetProperty("status").GetString());
        Assert.Equal("listingCancelled", Assert.Single(afterCancel.EnumerateArray()).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Conflict, editCancelled.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, market.StatusCode);
        var listed = mine.EnumerateArray().Single(l => l.GetProperty("id").GetString() == listingId);
        Assert.Equal("Müşteri siparişi iptal etti.", listed.GetProperty("cancelReason").GetString());
    }

    /// <summary>UC-10 gerçek veritabanıyla: işveren uygun şoförü görür, teklif gönderir, şoför kabul eder; yabancı 404; kabulün tekrarı aynı işi döndürür (H27).</summary>
    [Fact]
    public async Task Shipper_OffersTheJob_AndTheDriverAccepts()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var driverId = await IdOfAsync(driver);
        using var stranger = await ActiveDriverAsync("Ali Kaya");

        var candidatesResponse = await shipper.GetAsync(Url($"/listings/{listingId}/candidates"));
        var candidates = await ReadAsync(candidatesResponse);
        var offer = await ReadAsync(await shipper.PostAsJsonAsync(Url($"/listings/{listingId}/offers"), new { driverId }));
        var requestId = offer.GetProperty("requestId").GetString()!;
        var again = await shipper.PostAsJsonAsync(Url($"/listings/{listingId}/offers"), new { driverId });
        var mine = await ReadAsync(await driver.GetAsync(Url("/me/requests")));
        var byStranger = await stranger.PostAsync(Url($"/me/offers/{requestId}/accept"), null);
        var job = await ReadAsync(await driver.PostAsync(Url($"/me/offers/{requestId}/accept"), null));
        // H27: yanıt bağlantı koptuğu için telefona ulaşmadı, şoför yeniden basıyor: aynı iş döner, 409 yok.
        var retried = await driver.PostAsync(Url($"/me/offers/{requestId}/accept"), null);
        var shipperSide = await ReadAsync(await shipper.GetAsync(Url($"/listings/{listingId}/requests")));

        Assert.Contains(candidates.EnumerateArray(), c => c.GetProperty("driverId").GetString() == driverId);
        Assert.False(Phones.Any(await candidatesResponse.Content.ReadAsStringAsync()));
        Assert.Equal("pending", offer.GetProperty("requestStatus").GetString());
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal("shipperOffer", Assert.Single(mine.EnumerateArray()).GetProperty("direction").GetString());
        Assert.Equal(HttpStatusCode.NotFound, byStranger.StatusCode);
        Assert.Equal("matched", job.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.OK, retried.StatusCode);
        Assert.Equal(job.GetProperty("id").GetString(), (await ReadAsync(retried)).GetProperty("id").GetString());
        Assert.Equal("accepted", Assert.Single(shipperSide.EnumerateArray(), r => r.GetProperty("id").GetString() == requestId).GetProperty("status").GetString());
    }

    /// <summary>UC-13 gerçek veritabanıyla: şoför yazar, işveren okur (okundu), IBAN uyarısı; yabancı 404.</summary>
    [Fact]
    public async Task Sides_ExchangeMessages_AndReadReceiptsAreKept()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        var jobId = (await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null))).GetProperty("id").GetString()!;
        using var stranger = await ActiveDriverAsync("Ali Kaya");

        using var first = new MultipartFormDataContent { { new StringContent("Yarın 08:00'de rampadayım."), "text" } };
        var sent = await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/messages"), first));
        using var second = new MultipartFormDataContent { { new StringContent("IBAN: TR33 0006 1005 1978 6457 8413 26"), "text" } };
        var warned = await ReadAsync(await shipper.PostAsync(Url($"/jobs/{jobId}/messages"), second));
        var seenByShipper = await ReadAsync(await shipper.GetAsync(Url($"/jobs/{jobId}/messages")));
        var seenByDriver = await ReadAsync(await driver.GetAsync(Url($"/jobs/{jobId}/messages")));
        var peek = await stranger.GetAsync(Url($"/jobs/{jobId}/messages"));

        Assert.False(sent.GetProperty("paymentWarning").GetBoolean());
        Assert.True(warned.GetProperty("paymentWarning").GetBoolean());
        Assert.Equal(2, seenByShipper.GetProperty("messages").GetArrayLength());
        var mine = seenByDriver.GetProperty("messages")[0];
        Assert.True(mine.GetProperty("mine").GetBoolean());
        Assert.NotEqual(JsonValueKind.Null, mine.GetProperty("readAt").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, peek.StatusCode);
    }

    private static string SearchQuery(double lat, double lng, int radiusKm, bool matchOnly)
    {
        var from = DateTimeOffset.UtcNow;
        return $"/market/listings?originLat={lat.ToString(CultureInfo.InvariantCulture)}&originLng={lng.ToString(CultureInfo.InvariantCulture)}"
            + $"&radiusKm={radiusKm}&from={Uri.EscapeDataString(At(from))}&until={Uri.EscapeDataString(At(from.AddDays(7)))}&matchOnly={(matchOnly ? "true" : "false")}";
    }

    private static bool Lists(JsonElement page, string listingId) =>
        page.GetProperty("items").EnumerateArray().Any(item => item.GetProperty("id").GetString() == listingId);

    /// <summary>
    /// TC-07 (UC-03, FR-07) sınır değer, gerçek PostGIS ile: ilan Nilüfer merkezinde; arama başlangıcı tam kuzeyde
    /// 49,9 · 49,999 · 50,1 km uzakta (WGS84 jeodezik, GeographicLib ile hesaplandı). Yarıçap 50 km: ilk ikisi
    /// listelenir, üçüncüsü listelenmez. "50 km" noktası kayan nokta eşitliğine düşmesin diye 1 m içeride alındı.
    /// </summary>
    [Theory]
    [InlineData(40.6665949, true)]
    [InlineData(40.6674864, true)]
    [InlineData(40.6683959, false)]
    public async Task TC07_RadiusBoundary_50Km(double originLat, bool listed)
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");

        var page = await ReadAsync(await driver.GetAsync(Url(SearchQuery(originLat, 28.98472, 50, matchOnly: false))));

        Assert.Equal(listed, Lists(page, listingId));
    }

    /// <summary>
    /// TC-08 (UC-03, UC-04, FR-08) denklik sınıfı: geçerli ADR belgesi olmayan tanker şoförü, ADR'li ilanı varsayılan
    /// ("tercihlerime uygun") listede görmez; filtre kapalıyken "ADR" gerekçesiyle görür; talep 400 ile reddedilir.
    /// </summary>
    [Fact]
    public async Task TC08_DriverWithoutAdr_DoesNotGetAnAdrListing()
    {
        using var shipper = await ActiveShipperAsync();
        var created = await ReadAsync(await shipper.PostAsJsonAsync(Url("/listings"),
            await ListingBodyAsync(shipper, cargoType: "liquidBulk", trailer: "tanker", adrClass: "flammableLiquids")));
        var listingId = created.GetProperty("listing").GetProperty("id").GetString()!;
        using var driver = await ActiveDriverAsync("Tanker Şoförü");
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/preferences"), new
        {
            vehicle = new { plate = $"34 TK {Random.Shared.Next(1000, 9999)}", trailerType = "tanker", capacityTons = 26 },
            adrClasses = Array.Empty<string>(),
            cargoTypes = LiquidBulk,
            regions = Regions,
            maxDistanceKm = 1000,
        }));

        var matching = await ReadAsync(await driver.GetAsync(Url(SearchQuery(40.21722, 28.98472, 25, matchOnly: true))));
        var all = await ReadAsync(await driver.GetAsync(Url(SearchQuery(40.21722, 28.98472, 25, matchOnly: false))));
        var request = await driver.PostAsync(Url($"/market/listings/{listingId}/requests"), null);

        Assert.False(Lists(matching, listingId));
        var item = all.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("id").GetString() == listingId);
        Assert.False(item.GetProperty("fits").GetBoolean());
        Assert.Equal(["adr"], item.GetProperty("unmet").EnumerateArray().Select(u => u.GetString()));
        Assert.Equal(HttpStatusCode.BadRequest, request.StatusCode);
    }

    /// <summary>
    /// TC-10 (NFR-03, R4) güvenlik: eşleşmeden önce kullanıcının görebildiği hiçbir yanıtta karşı tarafın telefonu yok.
    /// Kontrol: eşleşme sonrası iş yanıtında telefon var (testin telefonu yakalayabildiğini gösterir).
    /// </summary>
    [Fact]
    public async Task TC10_NoPhoneNumberBeforeMatching()
    {
        using var shipper = await ActiveShipperAsync();
        var shipperId = await IdOfAsync(shipper);
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var driverId = await IdOfAsync(driver);
        var requestId = await RequestAsync(driver, listingId);

        string[] driverSees =
        [
            SearchQuery(40.21722, 28.98472, 50, matchOnly: false),
            $"/market/listings/{listingId}",
            $"/users/{shipperId}/profile",
            $"/users/{shipperId}/ratings",
            "/me/requests",
        ];
        string[] shipperSees =
        [
            $"/listings/{listingId}/requests",
            $"/listings/{listingId}/candidates",
            $"/users/{driverId}/profile",
            $"/users/{driverId}/ratings",
            "/me/listings",
        ];

        foreach (var path in driverSees)
        {
            await AssertNoPhoneAsync(driver, path);
        }

        foreach (var path in shipperSees)
        {
            await AssertNoPhoneAsync(shipper, path);
        }

        var job = await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null);
        Assert.True(Phones.Any(await job.Content.ReadAsStringAsync()));
    }

    private static async Task AssertNoPhoneAsync(HttpClient client, string path)
    {
        var response = await client.GetAsync(Url(path));
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{path}: {(int)response.StatusCode}");
        Assert.False(Phones.Any(body), $"{path} yanıtında telefon numarası var.");
    }
}
