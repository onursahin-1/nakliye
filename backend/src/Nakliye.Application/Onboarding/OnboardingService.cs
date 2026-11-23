using Nakliye.Application.Abstractions;
using Nakliye.Application.Auth;
using Nakliye.Application.Common;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Onboarding;

/// <summary>
/// UC-07 adım 5–7: kimlik/firma bilgileri, belge yükleme ve başvurunun yönetici incelemesine gönderilmesi.
/// </summary>
public sealed class OnboardingService(
    IUserRepository users,
    ICompanyRepository companies,
    IDocumentRepository documents,
    IFileStorage storage,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    public const string FullNameField = "fullName";
    public const string CompanyField = "company";

    private static readonly Dictionary<string, string> Labels = new()
    {
        [FullNameField] = "ad soyad",
        [CompanyField] = "firma bilgileri",
        [Code(DocumentType.DriverLicense)] = "sürücü belgesi",
        [Code(DocumentType.Src)] = "SRC belgesi",
        [Code(DocumentType.Adr)] = "ADR belgesi",
        [Code(DocumentType.TaxCertificate)] = "vergi levhası",
    };

    public async Task<OnboardingView> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await LoadUserAsync(userId, cancellationToken);
        return await BuildViewAsync(user, cancellationToken);
    }

    /// <summary>Şoför: ad soyad. İşveren: yetkili kişinin adı soyadı + firma unvanı + VKN.</summary>
    public async Task<OnboardingView> UpdateProfileAsync(Guid userId, ProfileInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var user = await LoadUserAsync(userId, cancellationToken);
        EnsureEditable(user);

        user.SetFullName(input.FullName);
        if (user.Role == UserRole.Shipper)
        {
            await SaveCompanyAsync(user, input, cancellationToken);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await BuildViewAsync(user, cancellationToken);
    }

    /// <summary>
    /// Belgeyi yükler. Aynı türde onaylanmamış bir belge varsa yenisi onun yerini alır.
    /// Dosyalar önce doğrulanır, sonra depoya yazılır; kayıt başarısız olursa yazılan dosyalar silinir.
    /// </summary>
    public async Task<DocumentInfo> UploadDocumentAsync(
        Guid userId,
        DocumentType type,
        DateOnly? validUntil,
        IReadOnlyList<UploadedFile> files,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(files);
        var user = await LoadUserAsync(userId, cancellationToken);
        var previous = (await documents.ListForUserAsync(userId, cancellationToken)).SingleOrDefault(d => d.Type == type);
        EnsureCanUpload(user, previous);

        var contents = new List<(byte[] Bytes, StoredFile File)>();
        foreach (var file in files)
        {
            var bytes = await ReadLimitedAsync(file, cancellationToken);
            var contentType = FileInspector.DetectContentType(bytes)
                ?? throw new AppException(AppErrorCode.Validation, "Yalnızca JPEG, PNG veya PDF dosyası yüklenebilir.");
            var key = $"documents/{userId:N}/{Guid.NewGuid():N}{FileInspector.ExtensionFor(contentType)}";
            contents.Add((bytes, new StoredFile(key, contentType, bytes.LongLength)));
        }

        // Alan kuralları (rol, dosya sayısı, geçerlilik) depoya bir şey yazılmadan önce denetlenir.
        var document = Document.Upload(user, type, validUntil, contents.Select(c => c.File).ToList(), clock.UtcNow);
        await StoreAndSaveAsync(document, previous, contents, cancellationToken);
        return DocumentInfo.From(document);
    }

    /// <summary>UC-07 adım 6 (ve 7a'da yeniden gönderim): eksik yoksa başvuru incelemeye düşer.</summary>
    public async Task<OnboardingView> SubmitAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await LoadUserAsync(userId, cancellationToken);
        EnsureEditable(user);
        var view = await BuildViewAsync(user, cancellationToken);
        if (view.Missing.Count > 0)
        {
            var list = string.Join(", ", view.Missing.Select(m => Labels[m]));
            throw new AppException(AppErrorCode.Validation, $"Göndermeden önce tamamla: {list}.");
        }

        user.SubmitForReview(clock.UtcNow);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await BuildViewAsync(user, cancellationToken);
    }

    /// <summary>Kullanıcının kendi belgesinin dosyası. Başkasının belgesi "bulunamadı" döner (R2).</summary>
    public async Task<(byte[] Content, string ContentType)> ReadOwnFileAsync(
        Guid userId,
        Guid documentId,
        int index,
        CancellationToken cancellationToken)
    {
        var document = await documents.FindAsync(documentId, cancellationToken);
        var file = document?.UserId == userId ? document.Files.SingleOrDefault(f => f.Index == index) : null;
        if (file is null)
        {
            throw new AppException(AppErrorCode.NotFound, "Dosya bulunamadı.");
        }

        return (await storage.ReadAsync(file.FileKey, cancellationToken), file.ContentType);
    }

    private static void EnsureEditable(User user)
    {
        if (!CanEdit(user))
        {
            var message = user.IsUnderReview
                ? "Başvurun inceleniyor; bu sırada bilgi ve belgeler değiştirilemez."
                : "Hesabın bu durumda bilgi ve belge değiştirilemez.";
            throw new AppException(AppErrorCode.Conflict, message);
        }
    }

    /// <summary>
    /// Başvuru düzenlenirken her belge yüklenebilir (onaylı olan hariç). Aktif hesap yalnızca eksik, reddedilmiş
    /// ya da süresi dolmuş belgesini yükler (UC-01 4a); belge incelemeye düşer, hesap açık kalır.
    /// </summary>
    private bool CanUpload(User user, Document? current)
    {
        var canChange = CanEdit(user) || (user.Status == UserStatus.Active && user.Role != UserRole.Admin);
        if (!canChange)
        {
            return false;
        }

        return current?.Status switch
        {
            null or DocumentStatus.Rejected => true,
            DocumentStatus.Pending => CanEdit(user),
            _ => current.ValidUntil < DateOnly.FromDateTime(clock.UtcNow.UtcDateTime),
        };
    }

    private void EnsureCanUpload(User user, Document? current)
    {
        if (CanUpload(user, current))
        {
            return;
        }

        if (current?.Status == DocumentStatus.Approved)
        {
            throw new AppException(AppErrorCode.Conflict, "Onaylanmış ve süresi geçmemiş belge değiştirilemez.");
        }

        if (current?.Status == DocumentStatus.Pending && user.Status == UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Conflict, "Bu belge zaten inceleniyor.");
        }

        EnsureEditable(user);
    }

    private static bool CanEdit(User user) =>
        user.Role != UserRole.Admin
        && (user.Status == UserStatus.Rejected || (user.Status == UserStatus.PendingApproval && !user.IsUnderReview));

    private static async Task<byte[]> ReadLimitedAsync(UploadedFile file, CancellationToken cancellationToken)
    {
        if (file.Length <= 0)
        {
            throw new AppException(AppErrorCode.Validation, "Dosya boş.");
        }

        if (file.Length > FileInspector.MaxFileBytes)
        {
            throw new AppException(AppErrorCode.Validation, "Dosya en fazla 10 MB olabilir.");
        }

        using var buffer = new MemoryStream((int)file.Length);
        await file.Content.CopyToAsync(buffer, cancellationToken);
        return buffer.ToArray();
    }

    private async Task StoreAndSaveAsync(
        Document document,
        Document? previous,
        List<(byte[] Bytes, StoredFile File)> contents,
        CancellationToken cancellationToken)
    {
        try
        {
            foreach (var (bytes, file) in contents)
            {
                await storage.SaveAsync(file.FileKey, bytes, file.ContentType, cancellationToken);
            }

            // Eski belgenin silinmesi ve yenisinin eklenmesi tek işlemde (transaction) kaydedilir.
            if (previous is not null)
            {
                documents.Remove(previous);
            }

            documents.Add(document);
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            await DeleteQuietlyAsync(contents.Select(c => c.File.FileKey));
            throw;
        }

        if (previous is not null)
        {
            await DeleteQuietlyAsync(previous.Files.Select(f => f.FileKey));
        }
    }

    /// <summary>Artık kullanılmayan dosyaları siler; silme hatası kullanıcının işlemini bozmaz.</summary>
    private async Task DeleteQuietlyAsync(IEnumerable<string> keys)
    {
        foreach (var key in keys)
        {
            try
            {
                await storage.DeleteAsync(key, CancellationToken.None);
            }
#pragma warning disable CA1031 // Silinemeyen dosya kullanıcının işlemini bozmamalı; depo türüne özgü hatalar burada bilinmez.
            catch (Exception)
#pragma warning restore CA1031
            {
                // Sahipsiz dosya kalır; ileride bir temizlik işi depodaki kayıtsız dosyaları silebilir.
            }
        }
    }

    private async Task SaveCompanyAsync(User user, ProfileInput input, CancellationToken cancellationToken)
    {
        var name = input.CompanyName ?? string.Empty;
        var taxNumber = (input.TaxNumber ?? string.Empty).Trim();
        if (await companies.IsTaxNumberTakenAsync(taxNumber, user.Id, cancellationToken))
        {
            throw new AppException(AppErrorCode.Conflict, "Bu vergi numarasıyla kayıtlı başka bir işveren var.");
        }

        var company = await companies.FindAsync(user.Id, cancellationToken);
        if (company is null)
        {
            companies.Add(Company.Create(user.Id, name, taxNumber));
        }
        else
        {
            company.Update(name, taxNumber);
        }
    }

    private async Task<User> LoadUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await users.FindByIdAsync(userId, cancellationToken)
        ?? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");

    private async Task<OnboardingView> BuildViewAsync(User user, CancellationToken cancellationToken)
    {
        var company = user.Role == UserRole.Shipper ? await companies.FindAsync(user.Id, cancellationToken) : null;
        var uploaded = await documents.ListForUserAsync(user.Id, cancellationToken);
        var slots = DocumentRules.ForRole(user.Role)
            .Select(rule =>
            {
                var current = uploaded.SingleOrDefault(d => d.Type == rule.Type);
                return new DocumentSlot(
                    rule.Type, rule.Required, rule.MinFiles, rule.MaxFiles, rule.AsksValidity, rule.ValidityRequired,
                    current is null ? null : DocumentInfo.From(current),
                    CanUpload(user, current));
            })
            .ToList();

        return new OnboardingView(
            UserInfo.From(user),
            company is null ? null : new CompanyInfo(company.Name, company.TaxNumber),
            slots,
            CanEdit(user),
            FindMissing(user, company, slots));
    }

    private static List<string> FindMissing(User user, Company? company, List<DocumentSlot> slots)
    {
        var missing = new List<string>();
        if (string.IsNullOrWhiteSpace(user.FullName))
        {
            missing.Add(FullNameField);
        }

        if (user.Role == UserRole.Shipper && company is null)
        {
            missing.Add(CompanyField);
        }

        // Zorunlu belge eksikse ya da herhangi bir belge reddedilmiş ve yenilenmemişse gönderilemez.
        missing.AddRange(slots
            .Where(slot => (slot.Required && slot.Current is null) || slot.Current?.Status == DocumentStatus.Rejected)
            .Select(slot => Code(slot.Type)));
        return missing;
    }

    /// <summary>DriverLicense → "driverLicense": API'nin JSON'daki enum yazımıyla aynı.</summary>
    private static string Code(DocumentType type)
    {
        var name = type.ToString();
        return string.Concat(name[..1].ToLowerInvariant(), name[1..]);
    }
}
