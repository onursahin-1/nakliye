using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Realtime;

/// <summary>API dışında (arka plan işleri tek başına, araçlar) kullanılan boş kanal: sinyal gönderilmez.</summary>
public sealed class NullRealtimeSignal : IRealtimeSignal
{
    public Task SendAsync(IReadOnlyCollection<RealtimeEvent> events, CancellationToken cancellationToken) => Task.CompletedTask;
}
