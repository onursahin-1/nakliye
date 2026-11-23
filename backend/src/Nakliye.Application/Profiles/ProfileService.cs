using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Profiles;

/// <summary>
/// UC-15 adım 2–4: herkese açık profil. Doğrulanmış belge rozetleri, üyelik süresi, tamamlanan iş sayısı, puanlar ve
/// yorumlar. İletişim bilgisi (telefon) ve plaka gösterilmez (NFR-03).
/// </summary>
/// <param name="VerifiedDocuments">Onaylı ve bugün geçerli belgeler.</param>
/// <param name="IsNewMember">3a: henüz puanı yok.</param>
/// <param name="Trailer">Yalnızca şoförde: dorse tipi (UC-10'da işveren için).</param>
public sealed record ProfileView(
    Guid UserId,
    string DisplayName,
    UserRole Role,
    DateTimeOffset MemberSince,
    int CompletedJobs,
    IReadOnlyList<DocumentType> VerifiedDocuments,
    bool IsNewMember,
    TrailerType? Trailer,
    decimal? CapacityTons,
    RatingProfileView Ratings);

public sealed class ProfileService(
    IUserRepository users,
    IDocumentRepository documents,
    IVehicleRepository vehicles,
    IJobRepository jobs,
    RatingService ratings,
    IClock clock)
{
    /// <summary>Profili yalnızca aktif hesaplar görür (UC-15 ön koşulu); silinmiş hesap ve yönetici profili yoktur.</summary>
    public async Task<ProfileView> GetAsync(Guid viewerId, Guid userId, CancellationToken cancellationToken)
    {
        var viewer = await users.FindByIdAsync(viewerId, cancellationToken);
        if (viewer?.Status != UserStatus.Active)
        {
            throw new AppException(AppErrorCode.Forbidden, "Profilleri hesabın onaylanınca görebilirsin.");
        }

        var user = await users.FindByIdAsync(userId, cancellationToken);
        if (user is null || user.Status == UserStatus.Deleted)
        {
            throw new AppException(AppErrorCode.NotFound, "Kullanıcı bulunamadı.");
        }

        // Yönetici ve bulunamayan kullanıcıyı RatingService ayıklar (404).
        var summary = await ratings.GetProfileAsync(user.Id, cancellationToken);
        var vehicle = user.Role == UserRole.Driver ? await vehicles.FindForDriverAsync(user.Id, cancellationToken) : null;
        return new ProfileView(
            user.Id,
            summary.DisplayName,
            user.Role,
            user.CreatedAt,
            await jobs.CountCompletedAsync(user.Id, cancellationToken),
            await VerifiedAsync(user.Id, cancellationToken),
            summary.Count == 0,
            vehicle?.TrailerType,
            vehicle?.CapacityTons,
            summary);
    }

    private async Task<IReadOnlyList<DocumentType>> VerifiedAsync(Guid userId, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(clock.UtcNow.ToOffset(TurkeyTime.Offset).DateTime);
        var list = await documents.ListForUserAsync(userId, cancellationToken);
        return list.Where(document => document.IsValidOn(today)).Select(document => document.Type).Distinct().Order().ToList();
    }
}
