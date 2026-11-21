using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Application.Notifications;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>FR-16 gerçek veritabanıyla: bildirim kutusu, telefona gönderim kuyruğu, gizlilik (NFR-03) ve yetki (R2).</summary>
public sealed partial class MatchingEndpointsTests
{
    private static string NewPushToken() => $"ExponentPushToken[{Guid.NewGuid():N}]";

    private static async Task<JsonElement> InboxAsync(HttpClient client) =>
        await ReadAsync(await client.GetAsync(Url("/notifications")));

    private static JsonElement Find(JsonElement inbox, string kind, string idName, string id) =>
        inbox.GetProperty("items").EnumerateArray().Single(item =>
            item.GetProperty("kind").GetString() == kind && item.GetProperty(idName).GetString() == id);

    /// <summary>Kuyrukta bekleyen tüm bildirimleri gönderir (arka plan servisinin bir turu).</summary>
    private async Task DispatchAllAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var dispatcher = scope.ServiceProvider.GetRequiredService<PushDispatcher>();
        int processed;
        do
        {
            processed = await dispatcher.DispatchAsync(CancellationToken.None);
        }
        while (processed >= PushDispatcher.BatchSize);
    }

    /// <summary>
    /// TC-56: yeni uygun ilan şoföre, talep işverene, onay şoföre gider; telefonuna token kaydeden şoföre anlık bildirim
    /// olarak da iletilir. Bildirimlerde telefon numarası yoktur.
    /// </summary>
    [Fact]
    public async Task Notifications_FollowTheMatch_AndReachThePhone()
    {
        using var shipper = await ActiveShipperAsync();
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        var token = NewPushToken();
        var register = await driver.PutAsJsonAsync(Url("/notifications/push-token"), new { token });
        Assert.Equal(HttpStatusCode.NoContent, register.StatusCode);

        var listingId = await PublishAsync(shipper);
        var alert = Find(await InboxAsync(driver), "listingMatch", "listingId", listingId);
        Assert.StartsWith("Sana uygun yeni yük", alert.GetProperty("title").GetString(), StringComparison.Ordinal);

        var requestId = await RequestAsync(driver, listingId);
        Find(await InboxAsync(shipper), "requestReceived", "listingId", listingId);
        var job = await ReadAsync(await shipper.PostAsync(Url($"/listings/{listingId}/requests/{requestId}/approve"), null));
        var jobId = job.GetProperty("id").GetString()!;
        var inboxResponse = await driver.GetAsync(Url("/notifications"));
        var inbox = await ReadAsync(inboxResponse);
        Find(inbox, "matched", "jobId", jobId);
        Assert.True(inbox.GetProperty("unread").GetInt32() >= 2);
        Assert.False(Phones.Any(await inboxResponse.Content.ReadAsStringAsync()));

        await DispatchAllAsync();
        var mine = factory.Push.Sent.Where(message => message.Token == token).ToList();
        Assert.Contains(mine, message => message.Data["kind"] == "listingMatch" && message.Data["listingId"] == listingId);
        Assert.Contains(mine, message => message.Data["kind"] == "matched" && message.Data["jobId"] == jobId);
        Assert.All(mine, message => Assert.False(Phones.Any(JsonSerializer.Serialize(message))));

        var readAll = await driver.PostAsync(Url("/notifications/read-all"), null);
        Assert.Equal(HttpStatusCode.NoContent, readAll.StatusCode);
        Assert.Equal(0, (await InboxAsync(driver)).GetProperty("unread").GetInt32());
    }

    /// <summary>R2: başkasının bildirimi okundu yapılamaz; geçersiz token reddedilir; çıkışta token silinir.</summary>
    [Fact]
    public async Task Notifications_AreOwnedByTheirUser()
    {
        using var shipper = await ActiveShipperAsync();
        using var driver = await ActiveDriverAsync("Hasan Yıldız");
        var listingId = await PublishAsync(shipper);
        var alertId = Find(await InboxAsync(driver), "listingMatch", "listingId", listingId).GetProperty("id").GetString();

        var stranger = await shipper.PostAsync(Url($"/notifications/{alertId}/read"), null);
        var invalid = await driver.PutAsJsonAsync(Url("/notifications/push-token"), new { token = "https://example.com/token" });
        var token = NewPushToken();
        await driver.PutAsJsonAsync(Url("/notifications/push-token"), new { token });
        var removed = await driver.PostAsJsonAsync(Url("/notifications/push-token/remove"), new { token });
        await PublishAsync(shipper);
        await DispatchAllAsync();
        var own = await driver.PostAsync(Url($"/notifications/{alertId}/read"), null);

        Assert.Equal(HttpStatusCode.NotFound, stranger.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.DoesNotContain(factory.Push.Sent, message => message.Token == token);
        Assert.Equal(HttpStatusCode.NoContent, own.StatusCode);
    }
}
