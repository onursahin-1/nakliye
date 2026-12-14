using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Accounts;

/// <summary>
/// Yönetici hesap işlemleri: kullanıcı listesi ve ayrıntısı, askıya alma, yeniden açma,
/// silme (anonimleştirme) ve panelden yönetici ekleme. Her işlem hesap geçmişine yazılır.
/// </summary>
public sealed class AccountAdminService(
    IUserRepository users,
    IAccountRepository accounts,
    ICompanyRepository companies,
    IDocumentRepository documents,
    IDocumentReviewRepository reviews,
    IVehicleRepository vehicles,
    IFileStorage storage,
    IUnitOfWork unitOfWork,
    IClock clock,
    IRatingRepository ratings)
{
    public const int MaxPageSize = 100;

    public async Task<UserListResult> ListAsync(UserSearch search, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(search);
        var normalized = search with
        {
            Page = Math.Max(1, search.Page),
            PageSize = Math.Clamp(search.PageSize, 1, MaxPageSize),
            Query = string.IsNullOrWhiteSpace(search.Query) ? null : search.Query.Trim(),
        };
        var page = await accounts.SearchAsync(normalized, cancellationToken);
        var pageUsers = page.Items.Select(row => row.User).ToList();
        var activity = await accounts.ActivityAsync(pageUsers, cancellationToken);
        var scores = await RatingsOfAsync(pageUsers, cancellationToken);
        var items = page.Items
            .Select(row => new UserListItem(
                row.User.Id, row.User.Role, row.User.Status, row.User.Phone, row.User.FullName,
                row.CompanyName, row.TaxNumber, row.User.CreatedAt, NoteFor(row.User),
                activity.GetValueOrDefault(row.User.Id)?.LastLoginAt,
                scores.GetValueOrDefault(row.User.Id)?.Average,
                scores.GetValueOrDefault(row.User.Id)?.Count ?? 0))
            .ToList();
        return new UserListResult(items, page.Total, normalized.Page, normalized.PageSize);
    }

    public async Task<UserDetail> GetAsync(Guid actorId, Guid userId, CancellationToken cancellationToken)
    {
        var user = await LoadAsync(userId, cancellationToken);
        var company = user.Role == UserRole.Shipper ? await companies.FindAsync(user.Id, cancellationToken) : null;
        var vehicle = user.Role == UserRole.Driver ? await vehicles.FindForDriverAsync(user.Id, cancellationToken) : null;
        var docs = await documents.ListForUserAsync(user.Id, cancellationToken);
        var block = await BlockReasonAsync(actorId, user, cancellationToken);
        var insight = await InsightAsync(user, cancellationToken);

        return new UserDetail(
            user.Id,
            user.Role,
            user.Status,
            user.Phone,
            user.FullName,
            user.CreatedAt,
            user.SuspensionReason,
            company?.Name,
            company?.TaxNumber,
            vehicle is null ? [] : [new VehicleInfo(vehicle.Plate, vehicle.TrailerType, vehicle.CapacityTons)],
            docs.OrderBy(d => d.Type).Select(d => new DocumentSummary(d.Type, d.Status, d.ValidUntil)).ToList(),
            await HistoryAsync(user, cancellationToken),
            block.Suspend is null,
            block.Delete is null,
            block.Delete ?? block.Suspend,
            insight.LastLoginAt,
            insight.HeldInEscrow,
            insight.RatingAverage,
            insight.RatingCount);
    }

    /// <summary>Askıya alınan kullanıcı giriş yapamaz; açık oturumları kapatılır.</summary>
    public async Task<UserDetail> SuspendAsync(Guid actorId, Guid userId, string reason, CancellationToken cancellationToken)
    {
        var user = await LoadAsync(userId, cancellationToken);
        var block = await BlockReasonAsync(actorId, user, cancellationToken);
        Refuse(block.Suspend);

        var now = clock.UtcNow;
        user.Suspend(reason);
        await accounts.RevokeSessionsAsync(user.Id, now, cancellationToken);
        accounts.AddEvent(AccountEvent.Record(user.Id, AccountEventType.Suspended, actorId, now, user.SuspensionReason));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await GetAsync(actorId, user.Id, cancellationToken);
    }

    public async Task<UserDetail> ReactivateAsync(Guid actorId, Guid userId, CancellationToken cancellationToken)
    {
        await EnsureActorAsync(actorId, cancellationToken);
        var user = await LoadAsync(userId, cancellationToken);
        user.Reactivate();
        accounts.AddEvent(AccountEvent.Record(user.Id, AccountEventType.Reactivated, actorId, clock.UtcNow));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return await GetAsync(actorId, user.Id, cancellationToken);
    }

    /// <summary>
    /// Hesabı siler (anonimleştirir): kişisel bilgiler, belgeler ve dosyaları kaldırılır; geçmiş işler
    /// "silinmiş kullanıcı" olarak kalır. Devam eden işi olan hesap silinemez. Gerekçe denetim kaydına yazılır.
    /// </summary>
    public async Task DeleteAsync(Guid actorId, Guid userId, string reason, CancellationToken cancellationToken)
    {
        var text = (reason ?? string.Empty).Trim();
        if (text.Length < User.MinReasonLength || text.Length > User.MaxReasonLength)
        {
            throw new AppException(AppErrorCode.Validation, $"Silme gerekçesi {User.MinReasonLength}–{User.MaxReasonLength} karakter olmalı.");
        }

        var user = await LoadAsync(userId, cancellationToken);
        var block = await BlockReasonAsync(actorId, user, cancellationToken);
        Refuse(block.Delete);

        var now = clock.UtcNow;
        var fileKeys = await accounts.RemovePersonalDataAsync(user, cancellationToken);
        user.Anonymize(now);
        accounts.AddEvent(AccountEvent.Record(user.Id, AccountEventType.Deleted, actorId, now, text));
        await unitOfWork.SaveChangesAsync(cancellationToken);

        foreach (var key in fileKeys)
        {
            await DeleteFileQuietlyAsync(key);
        }
    }

    /// <summary>Panelden yeni yönetici numarası ekler. Numara başka rolde kayıtlıysa eklenmez.</summary>
    public async Task<UserListItem> AddAdminAsync(Guid actorId, string phone, CancellationToken cancellationToken)
    {
        await EnsureActorAsync(actorId, cancellationToken);
        var normalized = User.NormalizePhone(phone);
        var existing = await users.FindByPhoneAsync(normalized, cancellationToken);
        if (existing is not null)
        {
            var message = existing.Role == UserRole.Admin
                ? "Bu numara zaten yönetici."
                : "Bu numara şoför veya işveren olarak kayıtlı; yönetici yapılamaz.";
            throw new AppException(AppErrorCode.Conflict, message);
        }

        var now = clock.UtcNow;
        var admin = User.CreateAdmin(normalized, now);
        users.Add(admin);
        accounts.AddEvent(AccountEvent.Record(admin.Id, AccountEventType.AdminAdded, actorId, now));
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return new UserListItem(admin.Id, admin.Role, admin.Status, admin.Phone, null, null, null, admin.CreatedAt, null, null, null, 0);
    }

    private sealed record Insight(DateTimeOffset? LastLoginAt, decimal HeldInEscrow, double? RatingAverage, int RatingCount);

    /// <summary>Kullanıcı sayfası için son giriş, emanetteki tutar ve puan özeti.</summary>
    private async Task<Insight> InsightAsync(User user, CancellationToken cancellationToken)
    {
        var activity = (await accounts.ActivityAsync([user], cancellationToken)).GetValueOrDefault(user.Id);
        var score = (await RatingsOfAsync([user], cancellationToken)).GetValueOrDefault(user.Id);
        return new Insight(activity?.LastLoginAt, activity?.HeldInEscrow ?? 0m, score?.Average, score?.Count ?? 0);
    }

    /// <summary>UC-06 puan özeti (genel puan ortalaması ve sayısı); puanı olmayan kullanıcı sözlükte yer almaz.</summary>
    private async Task<Dictionary<Guid, RatingSummary>> RatingsOfAsync(List<User> list, CancellationToken cancellationToken)
    {
        if (list.Count == 0)
        {
            return [];
        }

        var summaries = await ratings.SummarizeAsync(list.Select(u => u.Id).ToList(), cancellationToken);
        return summaries.ToDictionary(s => s.UserId);
    }

    private static string? NoteFor(User user) => user.Status switch
    {
        UserStatus.Suspended => user.SuspensionReason,
        UserStatus.PendingApproval when user.IsUnderReview => "Belgeleri inceleniyor",
        UserStatus.PendingApproval => "Belgelerini henüz göndermedi",
        UserStatus.Rejected => "Başvurusu reddedildi; düzeltmesi bekleniyor",
        _ => null,
    };

    private static void Refuse(string? reason)
    {
        if (reason is not null)
        {
            throw new AppException(AppErrorCode.Conflict, reason);
        }
    }

    private sealed record Blocks(string? Suspend, string? Delete);

    /// <summary>Askıya alma ve silmenin yapılamama nedenleri (yoksa null).</summary>
    private async Task<Blocks> BlockReasonAsync(Guid actorId, User user, CancellationToken cancellationToken)
    {
        await EnsureActorAsync(actorId, cancellationToken);
        if (user.Id == actorId)
        {
            const string self = "Kendi hesabını askıya alamaz ve silemezsin.";
            return new Blocks(self, self);
        }

        if (user.Role == UserRole.Admin && user.Status == UserStatus.Active && await accounts.CountActiveAdminsAsync(cancellationToken) <= 1)
        {
            const string last = "Son aktif yönetici askıya alınamaz ve silinemez.";
            return new Blocks(last, last);
        }

        var suspend = user.Status == UserStatus.Suspended ? "Hesap zaten askıda." : null;
        var delete = await accounts.HasOpenJobsAsync(user.Id, cancellationToken)
            ? "Devam eden işi olan hesap silinemez; iş tamamlanınca ya da iptal edilince tekrar dene."
            : null;
        return new Blocks(suspend, delete);
    }

    private async Task<IReadOnlyList<AccountHistoryItem>> HistoryAsync(User user, CancellationToken cancellationToken)
    {
        var events = await accounts.ListEventsAsync(user.Id, cancellationToken);
        var decisions = await reviews.ListForUserAsync(user.Id, cancellationToken);
        var actorIds = events.Select(e => e.ActorId).Concat(decisions.Select(d => d.AdminId)).Distinct().ToList();
        var actors = actorIds.Count == 0 ? [] : (await users.ListByIdsAsync(actorIds, cancellationToken)).ToDictionary(u => u.Id, u => u.Phone);
        string? Phone(Guid id) => actors.GetValueOrDefault(id);

        var history = new List<AccountHistoryItem> { new(user.CreatedAt, HistoryKind.Registered, null, null, null) };
        if (user.SubmittedAt is { } submitted)
        {
            history.Add(new AccountHistoryItem(submitted, HistoryKind.Submitted, null, null, null));
        }

        history.AddRange(decisions.Select(d => new AccountHistoryItem(
            d.ReviewedAt, d.Approved ? HistoryKind.DocumentApproved : HistoryKind.DocumentRejected, d.DocumentType, d.Reason, Phone(d.AdminId))));
        history.AddRange(events.Where(e => e.Type != AccountEventType.Deleted).Select(e => new AccountHistoryItem(
            e.OccurredAt, ToKind(e.Type), null, e.Reason, Phone(e.ActorId))));
        return history.OrderByDescending(h => h.At).ToList();
    }

    private static HistoryKind ToKind(AccountEventType type) => type switch
    {
        AccountEventType.AdminAdded => HistoryKind.AdminAdded,
        AccountEventType.Suspended => HistoryKind.Suspended,
        _ => HistoryKind.Reactivated,
    };

    private async Task EnsureActorAsync(Guid actorId, CancellationToken cancellationToken)
    {
        var actor = await users.FindByIdAsync(actorId, cancellationToken);
        if (actor is not { Role: UserRole.Admin, Status: UserStatus.Active })
        {
            throw new AppException(AppErrorCode.Forbidden, "Bu işlem için yönetici yetkisi gerekli.");
        }
    }

    private async Task<User> LoadAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(userId, cancellationToken);
        return user is null || user.IsDeleted
            ? throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.")
            : user;
    }

    private async Task DeleteFileQuietlyAsync(string key)
    {
        try
        {
            await storage.DeleteAsync(key, CancellationToken.None);
        }
#pragma warning disable CA1031 // Silinemeyen dosya işlemi bozmamalı; kayıt zaten silindi, dosya sahipsiz kalır.
        catch (Exception)
#pragma warning restore CA1031
        {
            // Dosya deposunda sahipsiz dosya kalır; temizlik işi sonradan silebilir.
        }
    }
}
