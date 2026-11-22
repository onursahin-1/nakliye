using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>
/// Gerçek veritabanıyla daha önce hiç çağrılmamış uçlar (TC-71): talep reddi ve teklif reddi (UC-04, UC-10),
/// mesaj fotoğrafı (UC-13), yöneticinin itirazdaki yazışması ve fotoğrafı (UC-14 adım 5), itirazı geri çekme (2a).
/// </summary>
public sealed partial class MatchingEndpointsTests
{
    [Fact]
    public async Task RejectedRequest_AndDeclinedOffer_AreClosed_AndCannotBeAccepted()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var asking = await ActiveDriverAsync("Mehmet Demir");
        using var offered = await ActiveDriverAsync("Hasan Yıldız");
        var requestId = await RequestAsync(asking, listingId);
        var offer = await ReadAsync(await shipper.PostAsJsonAsync(Url($"/listings/{listingId}/offers"), new { driverId = await IdOfAsync(offered) }));
        var offerId = offer.GetProperty("requestId").GetString()!;

        var rejected = await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/reject"), null);
        var byDriver = await asking.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/reject"), null);
        var approveAfter = await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null);
        var declinedByStranger = await asking.PostAsync(Url($"/me/offers/{offerId}/decline"), null);
        var declined = await offered.PostAsync(Url($"/me/offers/{offerId}/decline"), null);
        var acceptAfter = await offered.PostAsync(Url($"/me/offers/{offerId}/accept"), null);

        Assert.Equal(HttpStatusCode.NoContent, rejected.StatusCode);
        Assert.Contains(byDriver.StatusCode, new[] { HttpStatusCode.Forbidden, HttpStatusCode.NotFound });
        Assert.Equal(HttpStatusCode.Conflict, approveAfter.StatusCode);
        Assert.Contains(declinedByStranger.StatusCode, new[] { HttpStatusCode.Forbidden, HttpStatusCode.NotFound });
        Assert.Equal(HttpStatusCode.NoContent, declined.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, acceptAfter.StatusCode);
        Assert.Equal("rejected", StatusOf(await ReadAsync(await asking.GetAsync(Url("/me/requests"))), requestId));
        Assert.Equal("rejected", StatusOf(await ReadAsync(await offered.GetAsync(Url("/me/requests"))), offerId));
    }

    /// <summary>
    /// UC-13 fotoğraflı mesajı yalnızca taraflar görür; itiraz açılınca yönetici yazışmayı ve fotoğrafı görür
    /// (UC-14 adım 5); itirazı açan geri çekince ödeme şoföre geçer ve kuyruk boşalır (2a).
    /// </summary>
    [Fact]
    public async Task DisputedConversation_IsVisibleToTheAdmin_AndWithdrawingPaysTheDriver()
    {
        var (shipper, driver, jobId) = await MatchedJobAsync();
        using var _ = shipper;
        using var __ = driver;
        using var stranger = await ActiveDriverAsync("Ali Kaya");
        using var admin = await SignInAdminAsync(factory);
        using var form = new MultipartFormDataContent { { new StringContent("Paletler böyle bağlandı."), "text" } };
        var photo = new ByteArrayContent(Jpeg);
        photo.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/jpeg");
        form.Add(photo, "photo", "palet.jpg");
        var sent = await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/messages"), form));
        var messageId = sent.GetProperty("message").GetProperty("id").GetString()!;

        var shipperPhoto = await shipper.GetAsync(Url($"/jobs/{jobId}/messages/{messageId}/photo"));
        var strangerPhoto = await stranger.GetAsync(Url($"/jobs/{jobId}/messages/{messageId}/photo"));
        var adminBefore = await admin.GetAsync(Url($"/admin/disputes/{jobId}/messages"));

        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/loaded"));
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/in-transit"), null));
        await ReadAsync(await PostPhotoAsync(driver, $"/jobs/{jobId}/delivered"));
        await ReadAsync(await shipper.PostAsJsonAsync(Url($"/jobs/{jobId}/dispute"), new { reason = "missingOrDamaged", description = "İki palet hasarlı geldi." }));

        var conversation = await ReadAsync(await admin.GetAsync(Url($"/admin/disputes/{jobId}/messages")));
        var adminPhoto = await admin.GetAsync(Url($"/admin/disputes/{jobId}/messages/{messageId}/photo"));
        var driverAsAdmin = await driver.GetAsync(Url($"/admin/disputes/{jobId}/messages"));
        var withdrawnByDriver = await driver.PostAsync(Url($"/jobs/{jobId}/dispute/withdraw"), null);
        var withdrawn = await ReadAsync(await shipper.PostAsync(Url($"/jobs/{jobId}/dispute/withdraw"), null));
        var queue = await ReadAsync(await admin.GetAsync(Url("/admin/disputes")));

        Assert.Equal(Jpeg, await shipperPhoto.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.NotFound, strangerPhoto.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, adminBefore.StatusCode);
        var message = Assert.Single(conversation.GetProperty("messages").EnumerateArray());
        Assert.Equal("driver", message.GetProperty("sender").GetString());
        Assert.True(conversation.GetProperty("readOnly").GetBoolean());
        Assert.Equal(Jpeg, await adminPhoto.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.Forbidden, driverAsAdmin.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, withdrawnByDriver.StatusCode);
        Assert.Equal("completed", withdrawn.GetProperty("status").GetString());
        Assert.DoesNotContain(queue.EnumerateArray(), item => item.GetProperty("jobId").GetString() == jobId);
    }

    private static string? StatusOf(JsonElement requests, string requestId) =>
        requests.EnumerateArray().Single(r => r.GetProperty("id").GetString() == requestId).GetProperty("status").GetString();
}
