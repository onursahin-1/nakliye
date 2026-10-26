using Microsoft.EntityFrameworkCore;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.Infrastructure.Auth;

/// <summary>
/// Erişim token'ı 15 dakika geçerli; askıya alınan ya da silinen hesabın token'ı bu süre dolmadan da
/// işe yaramasın diye her oturumlu istekte hesabın güncel durumu sorulur (tek kolonluk, indeksli sorgu).
/// </summary>
public sealed class AccountStatusCheck(AppDbContext db)
{
    public async Task<bool> CanUseApiAsync(Guid userId, CancellationToken cancellationToken)
    {
        var status = await db.Users.AsNoTracking()
            .Where(user => user.Id == userId)
            .Select(user => (UserStatus?)user.Status)
            .SingleOrDefaultAsync(cancellationToken);
        return status is not null and not UserStatus.Suspended and not UserStatus.Deleted;
    }
}
