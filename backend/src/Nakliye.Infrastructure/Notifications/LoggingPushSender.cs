using Microsoft.Extensions.Logging;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Notifications;

/// <summary>Geliştirme ve test için: anlık bildirimi göndermez, log'a yazar. Token'ın yalnızca sonu görünür.</summary>
public sealed partial class LoggingPushSender(ILogger<LoggingPushSender> logger) : IPushSender
{
    public Task<PushSendResult> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(messages);
        if (logger.IsEnabled(LogLevel.Information))
        {
            foreach (var message in messages)
            {
                var token = Mask(message.Token);
                LogPush(logger, token, message.Title);
            }
        }

        return Task.FromResult(new PushSendResult([]));
    }

    internal static string Mask(string token) => token.Length > 8 ? "…" + token[^8..] : "***";

    [LoggerMessage(Level = LogLevel.Information, Message = "Sahte push → {Token}: {Title}")]
    private static partial void LogPush(ILogger logger, string token, string title);
}
