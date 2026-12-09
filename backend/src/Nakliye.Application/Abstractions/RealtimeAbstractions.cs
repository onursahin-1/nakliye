namespace Nakliye.Application.Abstractions;

/// <summary>Anlık olayın türü: istemci buna göre hangi listeyi yenileyeceğini seçer.</summary>
public enum RealtimeEventKind
{
    /// <summary>Kullanıcıya yeni bildirim yazıldı (FR-16).</summary>
    Notification,

    /// <summary>İş yazışmasına karşı taraftan yeni mesaj geldi (UC-13).</summary>
    Message,
}

/// <summary>
/// Bir kullanıcıya gidecek "verin değişti, yeniden sor" sinyali. İçerik taşımaz: istemci ayrıntıyı her zamanki uçlardan,
/// kendi yetkisiyle alır (R2, NFR-03).
/// </summary>
public sealed record RealtimeEvent(Guid UserId, RealtimeEventKind Kind, Guid? JobId);

/// <summary>
/// Anlık olay kanalı (SignalR). Kayıt veritabanına yazıldıktan sonra çağrılır; ulaşamazsa istemciler yoklamayla
/// (polling) güncellenmeye devam eder, bu yüzden hata hiçbir isteği bozmaz.
/// </summary>
public interface IRealtimeSignal
{
    Task SendAsync(IReadOnlyCollection<RealtimeEvent> events, CancellationToken cancellationToken);
}
