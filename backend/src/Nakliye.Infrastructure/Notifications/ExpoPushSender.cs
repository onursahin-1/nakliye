using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Notifications;

/// <summary>
/// Expo Push Service (teknoloji kararı: Expo Notifications). Expo, Android'de FCM'e, iOS'ta APNs'e iletir.
/// İstek başına en fazla 100 mesaj gönderilir; "DeviceNotRegistered" dönen token'lar silinmek üzere bildirilir.
/// https://docs.expo.dev/push-notifications/sending-notifications/
/// </summary>
public sealed class ExpoPushSender(HttpClient http, PushOptions options) : IPushSender
{
    public const int ChunkSize = 100;

    public static readonly Uri Endpoint = new("https://exp.host/--/api/v2/push/send");

    public async Task<PushSendResult> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(messages);
        var dead = new List<string>();
        foreach (var chunk in messages.Chunk(ChunkSize))
        {
            dead.AddRange(await SendChunkAsync(chunk, cancellationToken));
        }

        return new PushSendResult(dead);
    }

    private async Task<IReadOnlyList<string>> SendChunkAsync(PushMessage[] chunk, CancellationToken cancellationToken)
    {
        var payload = chunk.Select(message => new
        {
            to = message.Token,
            title = message.Title,
            body = message.Body,
            data = message.Data,
            sound = "default",
            priority = "high",
            channelId = "default",
        });
        using var content = JsonContent.Create(payload);
        using var request = new HttpRequestMessage(HttpMethod.Post, Endpoint);
        request.Content = content;
        if (!string.IsNullOrWhiteSpace(options.ExpoAccessToken))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.ExpoAccessToken);
        }

        using var response = await http.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();
        await using var body = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var document = await JsonDocument.ParseAsync(body, cancellationToken: cancellationToken);
        return UnregisteredTokens(chunk, document.RootElement);
    }

    /// <summary>Yanıttaki "data" dizisi gönderilen mesajlarla aynı sıradadır.</summary>
    internal static IReadOnlyList<string> UnregisteredTokens(PushMessage[] chunk, JsonElement root)
    {
        ArgumentNullException.ThrowIfNull(chunk);
        if (!root.TryGetProperty("data", out var tickets) || tickets.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var dead = new List<string>();
        var index = 0;
        foreach (var ticket in tickets.EnumerateArray())
        {
            if (index < chunk.Length && IsDeviceNotRegistered(ticket))
            {
                dead.Add(chunk[index].Token);
            }

            index++;
        }

        return dead;
    }

    private static bool IsDeviceNotRegistered(JsonElement ticket) =>
        ticket.TryGetProperty("details", out var details)
        && details.ValueKind == JsonValueKind.Object
        && details.TryGetProperty("error", out var error)
        && error.ValueKind == JsonValueKind.String
        && error.GetString() == "DeviceNotRegistered";
}
