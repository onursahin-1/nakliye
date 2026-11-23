using Nakliye.Domain.Common;

namespace Nakliye.Domain.Users;

/// <summary>Yöneticinin tek bir belge için kararı. Reddederken gerekçe zorunlu.</summary>
public sealed record DocumentDecision(DocumentType Type, bool Approve, string? Reason);

/// <summary>
/// Karar denetim kaydı (R5): kim, ne zaman, hangi belgeye ne karar verdi. Belge yeniden yüklenip
/// eskisi silinse de bu kayıt kalır; yeniden gönderilen başvuruda karar geçmişi buradan gösterilir.
/// </summary>
public sealed class DocumentReview : Entity
{
    private DocumentReview(Guid id, Guid userId, Guid documentId, DocumentType type, bool approved, string? reason, Guid adminId, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        DocumentId = documentId;
        DocumentType = type;
        Approved = approved;
        Reason = reason;
        AdminId = adminId;
        ReviewedAt = now;
    }

    private DocumentReview()
    {
    }

    /// <summary>Başvuru sahibi.</summary>
    public Guid UserId { get; private set; }

    /// <summary>Karar verilen belge. Belge sonradan değiştirilirse silinmiş bir belgeyi gösterebilir.</summary>
    public Guid DocumentId { get; private set; }

    public DocumentType DocumentType { get; private set; }

    public bool Approved { get; private set; }

    public string? Reason { get; private set; }

    public Guid AdminId { get; private set; }

    public DateTimeOffset ReviewedAt { get; private set; }

    internal static DocumentReview For(Document document, Guid adminId, DateTimeOffset now) => new(
        Guid.NewGuid(),
        document.UserId,
        document.Id,
        document.Type,
        document.Status == DocumentStatus.Approved,
        document.RejectionReason,
        adminId,
        now);
}

/// <summary>
/// UC-08: yönetici bekleyen her belge için karar verir; kararlar birlikte uygulanır.
/// Hepsi onaylanırsa hesap açılır, en az biri reddedilirse başvuru reddedilir ve kullanıcı
/// yalnızca reddedilen belgeleri yeniden yükler (onaylananlar korunur).
/// </summary>
public static class ApplicationReview
{
    /// <returns>Denetim kayıtları; çağıran bunları kalıcı olarak saklar.</returns>
    public static IReadOnlyList<DocumentReview> Decide(
        User applicant,
        IReadOnlyList<Document> documents,
        IReadOnlyList<DocumentDecision> decisions,
        Guid adminId,
        DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(applicant);
        ArgumentNullException.ThrowIfNull(documents);
        ArgumentNullException.ThrowIfNull(decisions);
        Guard.Against(documents.Any(d => d.UserId != applicant.Id), "Belgeler başvuru sahibine ait değil.");
        var pending = documents.Where(d => d.Status == DocumentStatus.Pending).ToDictionary(d => d.Type);
        var isUpdate = IsDocumentUpdate(applicant, pending.Count);
        Guard.Against(!applicant.IsUnderReview && !isUpdate, "Bu başvuru inceleme beklemiyor.");
        CheckCoverage(pending, decisions);

        var reviews = new List<DocumentReview>();
        foreach (var decision in decisions)
        {
            var document = pending[decision.Type];
            if (decision.Approve)
            {
                document.Approve(adminId, now);
            }
            else
            {
                document.Reject(adminId, decision.Reason ?? string.Empty, now);
            }

            reviews.Add(DocumentReview.For(document, adminId, now));
        }

        if (isUpdate)
        {
            // UC-01 4a: aktif hesabın sonradan yüklediği belge; karar hesabın durumunu değiştirmez.
            return reviews;
        }

        if (decisions.Any(d => !d.Approve))
        {
            applicant.Reject();
        }
        else
        {
            EnsureRequiredApproved(applicant, documents);
            applicant.Activate();
        }

        return reviews;
    }

    /// <summary>Aktif hesabın sonradan yüklediği (eksik, reddedilmiş ya da süresi dolmuş) belgelerin incelenmesi.</summary>
    public static bool IsDocumentUpdate(User applicant, int pendingCount)
    {
        ArgumentNullException.ThrowIfNull(applicant);
        return applicant.Status == UserStatus.Active && pendingCount > 0;
    }

    /// <summary>Her bekleyen belge için tam olarak bir karar olmalı; başka belgeye karar verilemez.</summary>
    private static void CheckCoverage(Dictionary<DocumentType, Document> pending, IReadOnlyList<DocumentDecision> decisions)
    {
        Guard.Against(pending.Count == 0, "Bu başvuruda karar bekleyen belge yok.");
        Guard.Against(decisions.Select(d => d.Type).Distinct().Count() != decisions.Count, "Bir belge için birden fazla karar gönderildi.");
        Guard.Against(decisions.Any(d => !pending.ContainsKey(d.Type)), "Karar yalnızca inceleme bekleyen belgeler için verilebilir.");
        Guard.Against(pending.Keys.Any(type => decisions.All(d => d.Type != type)), "Bekleyen her belge için onay ya da ret kararı ver.");
    }

    private static void EnsureRequiredApproved(User applicant, IReadOnlyList<Document> documents)
    {
        var missing = DocumentRules.ForRole(applicant.Role)
            .Where(rule => rule.Required)
            .Any(rule => !documents.Any(d => d.Type == rule.Type && d.Status == DocumentStatus.Approved));
        Guard.Against(missing, "Zorunlu belgelerin hepsi onaylanmadan hesap açılamaz.");
    }
}
