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

/// <summary>Bir belge türünün kuralları: kimler yükler, zorunlu mu, kaç dosya, geçerlilik tarihi istenir mi.</summary>
/// <param name="ValidityRequired">true: tarih zorunlu; false: isteğe bağlı ("süresiz" olabilir).</param>
/// <param name="AsksValidity">false ise tarih hiç sorulmaz (ör. vergi levhası).</param>
public sealed record DocumentRule(
    DocumentType Type,
    UserRole Role,
    bool Required,
    int MinFiles,
    int MaxFiles,
    bool AsksValidity,
    bool ValidityRequired);

/// <summary>UC-07 belge kuralları. Mobil ekran ve sunucu aynı listeyi kullanır.</summary>
public static class DocumentRules
{
    public const int MaxFilesPerDocument = 2;

    // Dizi olarak yazılır: koleksiyon ifadesi ([...]) derleyicinin ad alanı dışında yardımcı tip üretmesine yol açıyor.
    public static readonly IReadOnlyList<DocumentRule> All = new DocumentRule[]
    {
        // Ehliyetin sınıf bilgisi arka yüzde; ön ve arka iki ayrı fotoğraf istenir.
        new(DocumentType.DriverLicense, UserRole.Driver, Required: true, MinFiles: 2, MaxFiles: 2, AsksValidity: true, ValidityRequired: true),
        new(DocumentType.Src, UserRole.Driver, Required: true, MinFiles: 1, MaxFiles: 2, AsksValidity: true, ValidityRequired: false),
        new(DocumentType.Adr, UserRole.Driver, Required: false, MinFiles: 1, MaxFiles: 2, AsksValidity: true, ValidityRequired: true),
        new(DocumentType.TaxCertificate, UserRole.Shipper, Required: true, MinFiles: 1, MaxFiles: 2, AsksValidity: false, ValidityRequired: false),
    };

    public static IReadOnlyList<DocumentRule> ForRole(UserRole role) => All.Where(rule => rule.Role == role).ToList();

    public static DocumentRule For(DocumentType type) => All.Single(rule => rule.Type == type);
}

/// <summary>Belgeye ait tek dosya (ör. ehliyetin ön yüzü). Dosyanın kendisi şifreli olarak dosya deposunda durur.</summary>
public sealed class DocumentFile
{
    internal DocumentFile(Guid documentId, int index, string fileKey, string contentType, long sizeBytes)
    {
        DocumentId = documentId;
        Index = index;
        FileKey = fileKey;
        ContentType = contentType;
        SizeBytes = sizeBytes;
    }

    private DocumentFile()
    {
    }

    public Guid DocumentId { get; private set; }

    /// <summary>0: ön yüz / ilk sayfa, 1: arka yüz / ikinci sayfa.</summary>
    public int Index { get; private set; }

    /// <summary>Dosya deposundaki anahtar. Kullanıcının kendi dosya adı saklanmaz (R4).</summary>
    public string FileKey { get; private set; } = string.Empty;

    public string ContentType { get; private set; } = string.Empty;

    public long SizeBytes { get; private set; }
}

/// <summary>Yüklenecek dosyanın depoya yazıldıktan sonraki bilgisi.</summary>
public sealed record StoredFile(string FileKey, string ContentType, long SizeBytes);

/// <summary>Kullanıcının yüklediği belge (UC-07) ve yönetici kararı (UC-08).</summary>
public sealed class Document : Entity
{
    public const int MinReasonLength = 5;
    public const int MaxReasonLength = 500;

    private readonly List<DocumentFile> _files = [];

    private Document(Guid id, Guid userId, DocumentType type, DateOnly? validUntil, DateTimeOffset now)
        : base(id)
    {
        UserId = userId;
        Type = type;
        ValidUntil = validUntil;
        Status = DocumentStatus.Pending;
        UploadedAt = now;
    }

    private Document()
    {
    }

    public Guid UserId { get; private set; }

    public DocumentType Type { get; private set; }

    public IReadOnlyList<DocumentFile> Files => _files;

    /// <summary>null: süresiz veya tarihi sorulmayan belge.</summary>
    public DateOnly? ValidUntil { get; private set; }

    public DocumentStatus Status { get; private set; }

    public DateTimeOffset UploadedAt { get; private set; }

    public Guid? ReviewedBy { get; private set; }

    public DateTimeOffset? ReviewedAt { get; private set; }

    public string? RejectionReason { get; private set; }

    /// <summary>
    /// UC-07 adım 5: belge yüklenir. Rol, dosya sayısı ve geçerlilik tarihi türün kuralına uymalı;
    /// süresi geçmiş belge kabul edilmez (5a).
    /// </summary>
    public static Document Upload(
        User owner,
        DocumentType type,
        DateOnly? validUntil,
        IReadOnlyList<StoredFile> files,
        DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(owner);
        ArgumentNullException.ThrowIfNull(files);
        var rule = DocumentRules.For(type);
        Guard.Against(rule.Role != owner.Role, "Bu belge türü senin rolün için değil.");
        Guard.Against(files.Count < rule.MinFiles || files.Count > rule.MaxFiles, FileCountMessage(rule));
        var validity = CheckValidity(rule, validUntil, now);

        var document = new Document(Guid.NewGuid(), owner.Id, type, validity, now);
        for (var i = 0; i < files.Count; i++)
        {
            var file = files[i];
            document._files.Add(new DocumentFile(
                document.Id, i, Guard.NotBlank(file.FileKey, "Dosya", 300), Guard.NotBlank(file.ContentType, "Dosya türü", 50), file.SizeBytes));
        }

        return document;
    }

    /// <summary>Onaylı ve (varsa) süresi geçmemiş belge.</summary>
    public bool IsValidOn(DateOnly day) => Status == DocumentStatus.Approved && (ValidUntil is null || ValidUntil >= day);

    /// <summary>UC-08: belge onaylanır. İnceleme beklerken süresi dolmuş belge onaylanamaz.</summary>
    public void Approve(Guid adminId, DateTimeOffset now)
    {
        Guard.InState(Status, DocumentStatus.Pending, "onay");
        Guard.Against(ValidUntil < DateOnly.FromDateTime(now.UtcDateTime), "Süresi geçmiş belge onaylanamaz; gerekçeyle reddet.");
        Status = DocumentStatus.Approved;
        Review(adminId, now);
    }

    /// <summary>UC-08: belge reddedilir. Gerekçe kullanıcıya gösterilir; neyi düzelteceğini anlatmalı.</summary>
    public void Reject(Guid adminId, string reason, DateTimeOffset now)
    {
        Guard.InState(Status, DocumentStatus.Pending, "ret");
        var text = Guard.NotBlank(reason, "Ret gerekçesi", MaxReasonLength);
        Guard.Against(text.Length < MinReasonLength, $"Ret gerekçesi en az {MinReasonLength} karakter olmalı.");
        RejectionReason = text;
        Status = DocumentStatus.Rejected;
        Review(adminId, now);
    }

    private static DateOnly? CheckValidity(DocumentRule rule, DateOnly? validUntil, DateTimeOffset now)
    {
        if (!rule.AsksValidity)
        {
            return null;
        }

        Guard.Against(rule.ValidityRequired && validUntil is null, "Belgenin geçerlilik tarihini yaz.");
        Guard.Against(validUntil < DateOnly.FromDateTime(now.UtcDateTime), "Belgenin geçerlilik tarihi geçmiş.");
        return validUntil;
    }

    private static string FileCountMessage(DocumentRule rule) => rule.MinFiles == rule.MaxFiles
        ? $"Bu belge için {rule.MinFiles} dosya gerekli (ön ve arka yüz)."
        : $"Bu belge için {rule.MinFiles}–{rule.MaxFiles} dosya yüklenebilir.";

    private void Review(Guid adminId, DateTimeOffset now)
    {
        ReviewedBy = Guard.NotEmpty(adminId, "Yönetici");
        ReviewedAt = now;
    }
}
