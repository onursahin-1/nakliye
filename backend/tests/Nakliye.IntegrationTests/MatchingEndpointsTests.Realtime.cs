using System.Text.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>
/// TC-75 gerçek veritabanıyla: anlık olay kanalı (SignalR, /hubs/olaylar). Kayıttan sonra yalnızca ilgili kullanıcıya
/// içeriksiz "verin değişti" sinyali gider; token'sız bağlantı reddedilir.
/// </summary>
public sealed partial class MatchingEndpointsTests
{
    private static readonly TimeSpan SignalWait = TimeSpan.FromSeconds(15);

    /// <summary>
    /// Test sunucusu WebSocket desteklemediği için uzun yoklama (long polling) taşıması kullanılır; token aynı
    /// Authorization başlığıyla gider. Gelen sinyaller sırayla kanala yazılır.
    /// </summary>
    private async Task<(HubConnection Connection, Channel<JsonElement> Signals)> ListenAsync(HttpClient client)
    {
        var token = client.DefaultRequestHeaders.Authorization?.Parameter;
        var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(factory.Server.BaseAddress, "hubs/olaylar"), options =>
            {
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler();
                options.AccessTokenProvider = () => Task.FromResult(token);
            })
            .Build();
        var signals = Channel.CreateUnbounded<JsonElement>();
        connection.On<JsonElement>("olay", payload => signals.Writer.TryWrite(payload));
        await connection.StartAsync();
        return (connection, signals);
    }

    private static async Task<JsonElement> NextAsync(Channel<JsonElement> signals, string kind)
    {
        using var timeout = new CancellationTokenSource(SignalWait);
        while (true)
        {
            var payload = await signals.Reader.ReadAsync(timeout.Token);
            if (payload.GetProperty("kind").GetString() == kind)
            {
                return payload;
            }
        }
    }

    [Fact]
    public async Task RealtimeChannel_SignalsTheShipper_WhenADriverRequests_AndNotTheBystander()
    {
        using var shipper = await ActiveShipperAsync();
        var listingId = await PublishAsync(shipper);
        using var driver = await ActiveDriverAsync("Mehmet Demir");
        using var bystander = await ActiveShipperAsync();
        var (shipperConnection, shipperSignals) = await ListenAsync(shipper);
        var (bystanderConnection, bystanderSignals) = await ListenAsync(bystander);
        await using var _ = shipperConnection;
        await using var __ = bystanderConnection;

        await RequestAsync(driver, listingId);

        var signal = await NextAsync(shipperSignals, "notification");
        Assert.Equal(JsonValueKind.Null, signal.GetProperty("jobId").ValueKind);
        // Sinyal içerik taşımaz (NFR-03): yalnızca tür ve iş kimliği.
        Assert.Equal(2, signal.EnumerateObject().Count());
        Assert.Equal(0, bystanderSignals.Reader.Count);
    }

    [Fact]
    public async Task RealtimeChannel_SignalsTheOtherParty_WhenAMessageIsSent()
    {
        var (shipper, driver, jobId) = await MatchedJobAsync();
        using var _ = shipper;
        using var __ = driver;
        var (connection, signals) = await ListenAsync(shipper);
        await using var ___ = connection;

        using var text = new MultipartFormDataContent { { new StringContent("Yarın 08:00'de rampadayım."), "text" } };
        await ReadAsync(await driver.PostAsync(Url($"/jobs/{jobId}/messages"), text));

        var signal = await NextAsync(signals, "message");
        Assert.Equal(jobId, signal.GetProperty("jobId").GetString());
    }

    [Fact]
    public async Task RealtimeChannel_RejectsAConnectionWithoutAToken()
    {
        await using var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(factory.Server.BaseAddress, "hubs/olaylar"), options =>
            {
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler();
            })
            .Build();

        var error = await Assert.ThrowsAnyAsync<Exception>(() => connection.StartAsync());
        Assert.Contains("401", error.Message, StringComparison.Ordinal);
    }
}
