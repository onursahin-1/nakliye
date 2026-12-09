using System.Globalization;
using Microsoft.AspNetCore.SignalR;
using Nakliye.Application.Abstractions;

namespace Nakliye.Api.Realtime;

/// <summary>
/// Sinyali kullanıcının açık bağlantılarına iletir. Gövde yalnızca tür ve iş kimliğidir; bildirim metni ya da mesaj
/// içeriği gönderilmez (NFR-03).
/// </summary>
public sealed class HubRealtimeSignal(IHubContext<EventsHub> hub) : IRealtimeSignal
{
    public async Task SendAsync(IReadOnlyCollection<RealtimeEvent> events, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(events);
        foreach (var item in events)
        {
            var user = item.UserId.ToString("D", CultureInfo.InvariantCulture);
            await hub.Clients.User(user).SendAsync(EventsHub.EventName, new RealtimePayload(KindName(item.Kind), item.JobId), cancellationToken);
        }
    }

    internal static string KindName(RealtimeEventKind kind) => kind switch
    {
        RealtimeEventKind.Message => "message",
        _ => "notification",
    };
}

/// <summary>İstemciye giden gövde: { "kind": "notification" | "message", "jobId": "…" | null }.</summary>
public sealed record RealtimePayload(string Kind, Guid? JobId);
