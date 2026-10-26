using Nakliye.Domain.Users;

namespace Nakliye.Application.Admin;

/// <summary>Kuyruktaki işin türü: ilk başvuru (veya yeniden gönderim) ya da aktif hesabın belge güncellemesi.</summary>
public enum ReviewKind
{
    Application = 0,

    /// <summary>UC-01 4a: aktif hesap eksik, reddedilmiş ya da süresi dolmuş belgesini yükledi; hesap açık kalır.</summary>
    DocumentUpdate = 1,
}

/// <summary>Onay kuyruğundaki bir başvuru (UC-08 adım 1).</summary>
/// <param name="PendingDocuments">Karar bekleyen belgeler; yeniden gönderimde yalnızca yenilenenler.</param>
/// <param name="Resubmitted">Daha önce reddedilip düzeltilerek yeniden gönderildi.</param>
public sealed record ApplicationSummary(
    Guid UserId,
    UserRole Role,
    string Phone,
    string? FullName,
    string? CompanyName,
    string? TaxNumber,
    DateTimeOffset SubmittedAt,
    IReadOnlyList<DocumentType> PendingDocuments,
    bool Resubmitted,
    ReviewKind Kind);

public sealed record ReviewFile(int Index, string ContentType, long SizeBytes);

public sealed record ReviewDocument(
    Guid Id,
    DocumentType Type,
    DocumentStatus Status,
    DateOnly? ValidUntil,
    DateTimeOffset UploadedAt,
    DateTimeOffset? ReviewedAt,
    IReadOnlyList<ReviewFile> Files);

/// <param name="TaxNumberValid">VKN'nin kontrol hanesi tutuyor mu (eski kayıtlar için de gösterilir).</param>
public sealed record ReviewCompany(string Name, string TaxNumber, bool TaxNumberValid);

/// <summary>Geçmiş bir karar. Yönetici numarası, kararı kimin verdiğini gösterir (R5).</summary>
public sealed record ReviewHistoryItem(DocumentType Type, bool Approved, string? Reason, DateTimeOffset ReviewedAt, string AdminPhone);

/// <summary>İnceleme ekranının tüm verisi (UC-08 adım 2–3).</summary>
/// <param name="UnderReview">false ise başvuru sonuçlanmış; karar verilemez.</param>
public sealed record ApplicationDetail(
    Guid UserId,
    UserRole Role,
    UserStatus Status,
    string Phone,
    string? FullName,
    DateTimeOffset? SubmittedAt,
    bool UnderReview,
    ReviewKind Kind,
    ReviewCompany? Company,
    IReadOnlyList<ReviewDocument> Documents,
    IReadOnlyList<ReviewHistoryItem> History);

/// <summary>Kararın sonucu: hesap açıldı (active) ya da başvuru reddedildi (rejected).</summary>
public sealed record DecisionResult(Guid UserId, UserStatus Status);
