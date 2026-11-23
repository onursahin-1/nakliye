using System.Text.RegularExpressions;

namespace Nakliye.Application.Messaging;

/// <param name="Mine">Mesajı okuyan kullanıcı mı gönderdi.</param>
/// <param name="Sender">"driver" ya da "shipper" (yönetici görünümünde kimin yazdığı).</param>
public sealed record MessageView(Guid Id, bool Mine, string Sender, string Body, bool HasPhoto, DateTimeOffset SentAt, DateTimeOffset? ReadAt);

/// <summary>
/// UC-13: bir işin yazışması. <see cref="ReadOnly"/>: iş iptal edildiyse ya da tamamlanalı 30 gün geçtiyse (1a).
/// </summary>
public sealed record ConversationView(Guid JobId, bool ReadOnly, IReadOnlyList<MessageView> Messages);

/// <summary>Gönderilen mesaj. <see cref="PaymentWarning"/>: mesaj ödeme bilgisi içeriyor gibi görünüyor (3a).</summary>
public sealed record SentMessageView(MessageView Message, bool PaymentWarning);

/// <summary>
/// UC-13 3a: mesajda IBAN ya da platform dışı ödeme izi var mı? Gönderim engellenmez; gönderen, emanet güvencesinin
/// dışında kalacağı konusunda uyarılır.
/// </summary>
public static partial class PaymentHint
{
    public static bool Mentions(string? text) => text is not null && Pattern().IsMatch(text);

    // TR + 24 hane (boşluklu ya da boşluksuz) ya da "iban", "havale", "eft", "elden".
    [GeneratedRegex(@"\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b|\b(?:iban|havale|eft|elden)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, 100)]
    private static partial Regex Pattern();
}
