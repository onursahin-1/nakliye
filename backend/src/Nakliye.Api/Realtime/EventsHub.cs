using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Nakliye.Api.Realtime;

/// <summary>
/// Anlık olay kanalı (SignalR). İstemci yalnızca dinler: bağlandığı kullanıcıya <see cref="EventName"/> adıyla
/// "verin değişti" sinyali gelir, ayrıntıyı her zamanki uçlardan alır. Erişim token'ı ister; askıdaki hesap bağlanamaz.
/// </summary>
[Authorize]
public sealed class EventsHub : Hub
{
    public const string Path = "/hubs/olaylar";

    public const string EventName = "olay";
}
