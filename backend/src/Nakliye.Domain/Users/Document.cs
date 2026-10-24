using Nakliye.Domain.Common;

namespace Nakliye.Domain.Users;

public enum DocumentType
{
    DriverLicense = 0,
    Src = 1,
    Adr = 2,
    TaxCertificate = 3,
}

public enum DocumentStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
}

/// <summary>Kullanıcının yüklediği belge (UC-07) ve yönetici kararı (UC-08). Dosyanın kendisi S3 deposunda durur.</summary>
public sealed class Document : Entity
{
    private Document(Guid id, Guid userId, DocumentType type, string fileKey, DateOnly validUntil, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        Type = type;
        FileKey = fileKey;
        ValidUntil = validUntil;
        Status = DocumentStatus.Pending;
        UploadedAt = now;
    }

    private Document()
    {
    }

    public Guid UserId { get; private set; }

    public DocumentType Type { get; private set; }

    /// <summary>Dosya deposundaki anahtar; dosya adresi kullanıcıya süreli imzalı bağlantıyla verilir (R4).</summary>
    public string FileKey { get; private set; } = string.Empty;

    public DateOnly ValidUntil { get; private set; }

    public DocumentStatus Status { get; private set; }

    public DateTimeOffset UploadedAt { get; private set; }

    public Guid? ReviewedBy { get; private set; }

    public DateTimeOffset? ReviewedAt { get; private set; }

    public string? RejectionReason { get; private set; }

    /// <summary>UC-07 5a: süresi geçmiş belge kabul edilmez.</summary>
    public static Document Upload(Guid userId, DocumentType type, string fileKey, DateOnly validUntil, DateTimeOffset now)
    {
        Guard.Against(validUntil < DateOnly.FromDateTime(now.UtcDateTime), "Belgenin geçerlilik tarihi geçmiş.");
        return new Document(Guid.NewGuid(), Guard.NotEmpty(userId, "Kullanıcı"), type, Guard.NotBlank(fileKey, "Dosya", 300), validUntil, now);
    }

    public bool IsValidOn(DateOnly day) => Status == DocumentStatus.Approved && ValidUntil >= day;

    public void Approve(Guid adminId, DateTimeOffset now)
    {
        Guard.InState(Status, DocumentStatus.Pending, "onay");
        Status = DocumentStatus.Approved;
        Review(adminId, now);
    }

    public void Reject(Guid adminId, string reason, DateTimeOffset now)
    {
        Guard.InState(Status, DocumentStatus.Pending, "ret");
        RejectionReason = Guard.NotBlank(reason, "Ret gerekçesi", 500);
        Status = DocumentStatus.Rejected;
        Review(adminId, now);
    }

    private void Review(Guid adminId, DateTimeOffset now)
    {
        ReviewedBy = Guard.NotEmpty(adminId, "Yönetici");
        ReviewedAt = now;
    }
}
