using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Admin;

/// <summary>
/// UC-08: yönetici onay kuyruğu, başvuru inceleme ve karar.
/// API katmanı yalnızca "admin" rolündeki oturumlara izin verir; servis yine de kararı vereni denetler.
/// </summary>
public sealed class AdminReviewService(
    IUserRepository users,
    ICompanyRepository companies,
    IDocumentRepository documents,
    IDocumentReviewRepository reviews,
    IFileStorage storage,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    private const string AlreadyDecided = "Bu başvuru başka bir yönetici tarafından sonuçlandırıldı ya da artık inceleme beklemiyor.";

    /// <summary>Karar bekleyen başvurular ve belge güncellemeleri, en uzun bekleyen önce.</summary>
    public async Task<IReadOnlyList<ApplicationSummary>> ListPendingAsync(CancellationToken cancellationToken)
    {
        var applicants = (await users.ListUnderReviewAsync(cancellationToken))
            .Concat(await users.ListActiveWithPendingDocumentsAsync(cancellationToken))
            .ToList();
        if (applicants.Count == 0)
        {
            return [];
        }

        var ids = applicants.Select(u => u.Id).ToList();
        var docs = await documents.ListForUsersAsync(ids, cancellationToken);
        var firms = (await companies.ListAsync(ids, cancellationToken)).ToDictionary(c => c.UserId);
        var reviewed = (await reviews.ListReviewedUserIdsAsync(ids, cancellationToken)).ToHashSet();

        return applicants
            .Select(user =>
            {
                var company = firms.GetValueOrDefault(user.Id);
                var pending = docs.Where(d => d.UserId == user.Id && d.Status == DocumentStatus.Pending).ToList();
                var isUpdate = ApplicationReview.IsDocumentUpdate(user, pending.Count);
                var waitingSince = isUpdate ? pending.Min(d => d.UploadedAt) : user.SubmittedAt!.Value;
                return new ApplicationSummary(
                    user.Id, user.Role, user.Phone, user.FullName, company?.Name, company?.TaxNumber, waitingSince,
                    pending.Select(d => d.Type).Order().ToList(), !isUpdate && reviewed.Contains(user.Id),
                    isUpdate ? ReviewKind.DocumentUpdate : ReviewKind.Application);
            })
            .OrderBy(summary => summary.SubmittedAt)
            .ToList();
    }

    public async Task<ApplicationDetail> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await LoadApplicantAsync(userId, cancellationToken);
        var company = user.Role == UserRole.Shipper ? await companies.FindAsync(user.Id, cancellationToken) : null;
        var docs = await documents.ListForUserAsync(user.Id, cancellationToken);
        var history = await reviews.ListForUserAsync(user.Id, cancellationToken);
        var adminIds = history.Select(r => r.AdminId).Distinct().ToList();
        var admins = adminIds.Count == 0 ? [] : (await users.ListByIdsAsync(adminIds, cancellationToken)).ToDictionary(u => u.Id, u => u.Phone);

        var pendingCount = docs.Count(d => d.Status == DocumentStatus.Pending);
        var isUpdate = ApplicationReview.IsDocumentUpdate(user, pendingCount);
        return new ApplicationDetail(
            user.Id,
            user.Role,
            user.Status,
            user.Phone,
            user.FullName,
            isUpdate ? docs.Where(d => d.Status == DocumentStatus.Pending).Min(d => d.UploadedAt) : user.SubmittedAt,
            user.IsUnderReview || isUpdate,
            isUpdate ? ReviewKind.DocumentUpdate : ReviewKind.Application,
            company is null ? null : new ReviewCompany(company.Name, company.TaxNumber, Vkn.IsValid(company.TaxNumber)),
            docs.OrderBy(d => d.Type).Select(ToReviewDocument).ToList(),
            history.Select(r => new ReviewHistoryItem(r.DocumentType, r.Approved, r.Reason, r.ReviewedAt, admins.GetValueOrDefault(r.AdminId, "?"))).ToList());
    }

    /// <summary>Başvuru belgesinin dosyası (şifresi çözülmüş). Yönetici her kullanıcının belgesini görebilir.</summary>
    public async Task<(byte[] Content, string ContentType)> ReadFileAsync(Guid documentId, int index, CancellationToken cancellationToken)
    {
        var document = await documents.FindAsync(documentId, cancellationToken);
        var file = document?.Files.SingleOrDefault(f => f.Index == index)
            ?? throw new AppException(AppErrorCode.NotFound, "Dosya bulunamadı.");
        return (await storage.ReadAsync(file.FileKey, cancellationToken), file.ContentType);
    }

    /// <summary>
    /// UC-08 adım 4–5: kararlar birlikte uygulanır ve denetim kaydına yazılır.
    /// Aynı başvuruya iki yönetici aynı anda karar verirse ikincisi çakışma hatası alır (iyimser kilit).
    /// </summary>
    public async Task<DecisionResult> DecideAsync(
        Guid adminId,
        Guid userId,
        IReadOnlyList<DocumentDecision> decisions,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(decisions);
        await EnsureAdminAsync(adminId, cancellationToken);
        var user = await LoadApplicantAsync(userId, cancellationToken);
        var docs = await documents.ListForUserAsync(user.Id, cancellationToken);
        var pendingCount = docs.Count(d => d.Status == DocumentStatus.Pending);
        var documentUpdate = !user.IsUnderReview && ApplicationReview.IsDocumentUpdate(user, pendingCount);
        if (!user.IsUnderReview && !documentUpdate)
        {
            throw new AppException(AppErrorCode.Conflict, AlreadyDecided);
        }

        foreach (var review in ApplicationReview.Decide(user, docs, decisions, adminId, clock.UtcNow))
        {
            reviews.Add(review);
        }

        notifier.AccountReviewed(user, documentUpdate);

        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException ex) when (ex.Code == AppErrorCode.Conflict)
        {
            throw new AppException(AppErrorCode.Conflict, AlreadyDecided, null, ex);
        }

        return new DecisionResult(user.Id, user.Status);
    }

    private static ReviewDocument ToReviewDocument(Document document) => new(
        document.Id,
        document.Type,
        document.Status,
        document.ValidUntil,
        document.UploadedAt,
        document.ReviewedAt,
        document.Files.OrderBy(f => f.Index).Select(f => new ReviewFile(f.Index, f.ContentType, f.SizeBytes)).ToList());

    private async Task EnsureAdminAsync(Guid adminId, CancellationToken cancellationToken)
    {
        var admin = await users.FindByIdAsync(adminId, cancellationToken);
        if (admin is not { Role: UserRole.Admin, Status: UserStatus.Active })
        {
            throw new AppException(AppErrorCode.Forbidden, "Bu işlem için yönetici yetkisi gerekli.");
        }
    }

    /// <summary>Başvuru sahibi şoför ya da işveren olmalı; yönetici hesapları başvuru değildir.</summary>
    private async Task<User> LoadApplicantAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(userId, cancellationToken);
        return user is null || user.Role == UserRole.Admin || user.IsDeleted
            ? throw new AppException(AppErrorCode.NotFound, "Başvuru bulunamadı.")
            : user;
    }
}

/// <summary>
/// Yönetici hesapları uygulamadan açılamaz; sunucu ayarındaki numaralar açılışta yönetici olarak oluşturulur.
/// Numara zaten bir şoför veya işverene aitse yetki verilmez (hesap rolü sonradan değişmez).
/// </summary>
public sealed class AdminProvisioning(IUserRepository users, IUnitOfWork unitOfWork, IClock clock)
{
    /// <returns>Yönetici yapılamayan (başka rolde kayıtlı) numaralar.</returns>
    public async Task<IReadOnlyList<string>> EnsureAdminsAsync(IEnumerable<string> phones, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(phones);
        var conflicts = new List<string>();
        var created = false;
        foreach (var phone in phones.Select(User.NormalizePhone).Distinct())
        {
            var existing = await users.FindByPhoneAsync(phone, cancellationToken);
            if (existing is null)
            {
                users.Add(User.CreateAdmin(phone, clock.UtcNow));
                created = true;
            }
            else if (existing.Role != UserRole.Admin)
            {
                conflicts.Add(phone);
            }
        }

        if (created)
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }

        return conflicts;
    }
}
