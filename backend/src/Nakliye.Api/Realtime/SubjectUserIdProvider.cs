using System.Globalization;
using Microsoft.AspNetCore.SignalR;
using Nakliye.Infrastructure.Auth;

namespace Nakliye.Api.Realtime;

/// <summary>Bağlantıyı token'daki kullanıcı kimliğiyle (sub) eşler; sinyal yalnızca o kullanıcının bağlantılarına gider.</summary>
public sealed class SubjectUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection)
    {
        ArgumentNullException.ThrowIfNull(connection);
        return JwtTokenIssuer.ReadUserId(connection.User)?.ToString("D", CultureInfo.InvariantCulture);
    }
}
