using System.Text.RegularExpressions;
using Nakliye.Domain.Common;

namespace Nakliye.Domain.Notifications;

/// <summary>
/// Kullanıcının anlık bildirim alacağı cihaz (Expo push token'ı). Bir kullanıcının birden çok cihazı olabilir; bir token
/// ise tek kullanıcıya aittir: aynı telefonda başka hesaba geçilirse token yeni hesaba taşınır.
/// </summary>
public sealed partial class PushDevice : Entity
{
    public const int MaxTokenLength = 200;

    private PushDevice(Guid id, Guid userId, string token, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        Token = token;
        RegisteredAt = now;
    }

    private PushDevice()
    {
    }

    public Guid UserId { get; private set; }

    public string Token { get; private set; } = string.Empty;

    public DateTimeOffset RegisteredAt { get; private set; }

    public static PushDevice Register(Guid userId, string token, DateTimeOffset now) =>
        new(Guid.NewGuid(), Guard.NotEmpty(userId, "Kullanıcı"), Normalize(token), now);

    /// <summary>"ExponentPushToken[...]" ya da "ExpoPushToken[...]" biçiminde olmalı.</summary>
    public static bool IsValidToken(string? token) =>
        token is not null && token.Length <= MaxTokenLength && TokenPattern().IsMatch(token.Trim());

    public static string Normalize(string? token)
    {
        Guard.Against(!IsValidToken(token), "Bildirim token'ı geçersiz.");
        return token!.Trim();
    }

    /// <summary>Aynı cihazda başka hesaba geçildi: bildirimler artık yeni hesaba gider.</summary>
    public void TransferTo(Guid userId, DateTimeOffset now)
    {
        UserId = Guard.NotEmpty(userId, "Kullanıcı");
        RegisteredAt = now;
    }

    [GeneratedRegex(@"^Expo(nent)?PushToken\[[A-Za-z0-9_\-]{10,150}\]$", RegexOptions.CultureInvariant, 100)]
    private static partial Regex TokenPattern();
}
