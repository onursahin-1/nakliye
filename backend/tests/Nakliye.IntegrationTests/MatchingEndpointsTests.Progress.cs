using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Jobs;
using Nakliye.Infrastructure.Persistence;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-12 adım 1 ve 3a gerçek veritabanıyla; NFR-04: aynı anda iki teslim onayı tek ödeme yazar (H14).</summary>
public sealed partial class MatchingEndpointsTests
{
    private async Task<(HttpClient Shipper, HttpClient Driver, string JobId)> MatchedJobAsync()
    {
        var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        var driver = await ActiveDriverAsync("Mehmet Demir");
        var requestId = await RequestAsync(driver, listingId);
        var job = await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null));
        return (shipper, driver, job.GetProperty("id").GetString()!);
    }

    [Fact]
    public async Task Driver_ReportsArrival_AndDelay_AndTheShipperSeesBoth()
    {
        var (shipper, driver, jobId) = await MatchedJobAsync();
        using var _ = shipper;
        using var __ = driver;
        // H16: Türkiye saatiyle (+03:00) gönderilen tahmini varış da kabul edilir.
        var eta = At(DateTimeOffset.UtcNow.AddHours(5));

        var arrived = await driver.PostAsync(Url($"/jobs/{jobId}/arrived"), null);
        var again = await driver.PostAsync(Url($"/jobs/{jobId}/arrived"), null);
        var byShipper = await shipper.PostAsJsonAsync(Url($"/jobs/{jobId}/delay"), new { estimatedArrival = eta, reason = "Gümrük kuyruğu uzun." });
        var tooShort = await driver.PostAsJsonAsync(Url($"/jobs/{jobId}/delay"), new { estimatedArrival = eta, reason = "Yok" });
        var delayed = await ReadAsync(await driver.PostAsJsonAsync(Url($"/jobs/{jobId}/delay"), new { estimatedArrival = eta, reason = "Gümrük kuyruğu uzun." }));
        var seen = await ReadAsync(await shipper.GetAsync(Url($"/jobs/{jobId}")));
        var inbox = await ReadAsync(await shipper.GetAsync(Url("/notifications")));

        Assert.Equal(HttpStatusCode.OK, arrived.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, byShipper.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooShort.StatusCode);
        Assert.Equal("Gümrük kuyruğu uzun.", delayed.GetProperty("delayReason").GetString());
        Assert.NotEqual(System.Text.Json.JsonValueKind.Null, seen.GetProperty("arrivedAtPickupAt").ValueKind);
        Assert.Equal("Gümrük kuyruğu uzun.", seen.GetProperty("delayReason").GetString());
        var titles = inbox.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("title").GetString()).ToList();
        Assert.Contains("Şoför yükleme noktasında", titles);
        Assert.Contains("Gecikme bildirildi", titles);
    }

    /// <summary>
    /// TC-69 gerçek veritabanıyla (UC-12 4a): bağlantısız kaydedilip sonradan gönderilen "yola çıktım" cihazdaki
    /// zamanıyla geçmişe yazılır; 24 saatten eski zaman 400 alır ve işi değiştirmez.
    /// </summary>
    [Fact]
    public async Task OfflineStep_IsRecordedWithItsDeviceTime()
    {
        var (shipper, driver, jobId) = await MatchedJobAsync();
        using var _ = shipper;
        using var __ = driver;
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        var offlineAt = DateTimeOffset.UtcNow;
        await Task.Delay(TimeSpan.FromMilliseconds(1500));
        string Query(DateTimeOffset at) => Uri.EscapeDataString(At(at));

        var stale = await driver.PostAsync(Url($"/jobs/{jobId}/in-transit?occurredAt={Query(offlineAt.AddHours(-25))}"), null);
        var sent = await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit?occurredAt={Query(offlineAt)}"), null));

        Assert.Equal(HttpStatusCode.BadRequest, stale.StatusCode);
        var last = sent.GetProperty("events").EnumerateArray().Last();
        Assert.Equal("inTransit", last.GetProperty("status").GetString());
        Assert.Equal(offlineAt.ToUnixTimeMilliseconds(), last.GetProperty("at").GetDateTimeOffset().ToUnixTimeMilliseconds());
        Assert.Contains("Çevrimdışı kaydedildi", last.GetProperty("note").GetString(), StringComparison.Ordinal);
    }

    /// <summary>H14 / NFR-04: işveren "Teslimi onayla"ya iki kez aynı anda dokunur; ödeme bir kez yazılır, ikincisi 409.</summary>
    [Fact]
    public async Task TwoConfirmationsAtTheSameTime_ReleaseThePaymentOnce()
    {
        var (shipper, driver, jobId) = await MatchedJobAsync();
        using var _ = shipper;
        using var __ = driver;
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit"), null));
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/delivered"));

        var responses = await Task.WhenAll(
            shipper.PostAsync(Url($"/jobs/{jobId}/confirm"), null),
            shipper.PostAsync(Url($"/jobs/{jobId}/confirm"), null));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = Guid.Parse(jobId);
        Assert.Equal(1, await db.Payments.CountAsync(p => p.JobId == id && p.Type == PaymentType.Release));
    }

    /// <summary>H15: askıya alınan işverenin ilanı şoföre görünmez, talep alamaz; hesap yeniden açılınca geri gelir.</summary>
    [Fact]
    public async Task ListingOfASuspendedShipper_IsHidden_UntilTheAccountIsReopened()
    {
        using var shipper = await ActiveShipperAsync();
        var shipperId = await IdOfAsync(shipper);
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        using var admin = await SignInAdminAsync(factory);

        await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/users/{shipperId}/suspend"), new { reason = "Sahte belge şüphesi." }));
        var hidden = await driver.GetAsync(Url($"/market/listings/{listingId}"));
        var refused = await driver.PostAsync(Url($"/market/listings/{listingId}/requests"), null);
        await ReadAsync(await admin.PostAsync(Url($"/admin/users/{shipperId}/reactivate"), null));
        var back = await driver.GetAsync(Url($"/market/listings/{listingId}"));

        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, refused.StatusCode);
        Assert.Equal(HttpStatusCode.OK, back.StatusCode);
    }
}
