using Nakliye.Application.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Onboarding;

/// <summary>Yüklenen dosyanın ham hâli. API katmanı form dosyasından oluşturur.</summary>
public sealed record UploadedFile(Stream Content, long Length);

/// <param name="CompanyName">Yalnızca işveren için.</param>
/// <param name="TaxNumber">Yalnızca işveren için; 10 haneli VKN.</param>
public sealed record ProfileInput(string FullName, string? CompanyName, string? TaxNumber);

public sealed record CompanyInfo(string Name, string TaxNumber);

public sealed record DocumentInfo(
    Guid Id,
    DocumentType Type,
    DocumentStatus Status,
    DateOnly? ValidUntil,
    int FileCount,
    DateTimeOffset UploadedAt,
    string? RejectionReason,
    DateTimeOffset? ReviewedAt)
{
    public static DocumentInfo From(Document document)
    {
        ArgumentNullException.ThrowIfNull(document);
        return new DocumentInfo(
            document.Id,
            document.Type,
            document.Status,
            document.ValidUntil,
            document.Files.Count,
            document.UploadedAt,
            document.RejectionReason,
            document.ReviewedAt);
    }
}

/// <summary>Bir belge türünün kuralı ve (varsa) yüklenmiş güncel belge.</summary>
/// <param name="CanUpload">
/// Bu türde şimdi belge yüklenebilir mi. Başvuru düzenlenirken her tür; aktif hesapta yalnızca eksik,
/// reddedilmiş ya da süresi dolmuş belge (UC-01 4a). İncelemedeki ve geçerli onaylı belge değiştirilemez.
/// </param>
public sealed record DocumentSlot(
    DocumentType Type,
    bool Required,
    int MinFiles,
    int MaxFiles,
    bool AsksValidity,
    bool ValidityRequired,
    DocumentInfo? Current,
    bool CanUpload);

/// <summary>
/// Belge ekranının tüm durumu (UC-07 adım 5–7).
/// </summary>
/// <param name="CanEdit">Bilgi ve belgeler değiştirilebilir mi (inceleme sürerken veya onaydan sonra hayır).</param>
/// <param name="Missing">Göndermek için eksik olanlar: "fullName", "company" veya belge türü ("driverLicense", "src" …).</param>
public sealed record OnboardingView(
    UserInfo User,
    CompanyInfo? Company,
    IReadOnlyList<DocumentSlot> Documents,
    bool CanEdit,
    IReadOnlyList<string> Missing)
{
    public bool CanSubmit => CanEdit && Missing.Count == 0;
}
