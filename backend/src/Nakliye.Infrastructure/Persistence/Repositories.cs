using Microsoft.EntityFrameworkCore;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;
using Npgsql;

namespace Nakliye.Infrastructure.Persistence;

internal sealed class UserRepository(AppDbContext db) : IUserRepository
{
    public Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken) =>
        db.Users.SingleOrDefaultAsync(user => user.Phone == phone, cancellationToken);

    public Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken) =>
        db.Users.SingleOrDefaultAsync(user => user.Id == id, cancellationToken);

    public void Add(User user) => db.Users.Add(user);

    public void AddDriverProfile(DriverProfile profile) => db.DriverProfiles.Add(profile);
}

internal sealed class OtpChallengeRepository(AppDbContext db) : IOtpChallengeRepository
{
    public Task<OtpChallenge?> FindLatestAsync(string phone, CancellationToken cancellationToken) =>
        db.OtpChallenges
            .Where(otp => otp.Phone == phone)
            .OrderByDescending(otp => otp.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public void Add(OtpChallenge challenge) => db.OtpChallenges.Add(challenge);
}

internal sealed class RefreshTokenRepository(AppDbContext db) : IRefreshTokenRepository
{
    public Task<RefreshToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken) =>
        db.RefreshTokens.SingleOrDefaultAsync(token => token.TokenHash == tokenHash, cancellationToken);

    public async Task<IReadOnlyList<RefreshToken>> FindActiveForUserAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        await db.RefreshTokens
            .Where(token => token.UserId == userId && token.RevokedAt == null && token.ExpiresAt > now)
            .ToListAsync(cancellationToken);

    public void Add(RefreshToken token) => db.RefreshTokens.Add(token);
}

internal sealed class UnitOfWork(AppDbContext db) : IUnitOfWork
{
    private const string UniqueViolation = "23505";

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            // Aynı kayıt iki istekte aynı anda değiştirildi (ör. aynı koda eşzamanlı deneme).
            throw new AppException(AppErrorCode.Conflict, "İşlem başka bir istekle çakıştı. Tekrar dene.", null, ex);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: UniqueViolation })
        {
            throw new AppException(AppErrorCode.Conflict, "Bu kayıt zaten var.", null, ex);
        }
    }
}
