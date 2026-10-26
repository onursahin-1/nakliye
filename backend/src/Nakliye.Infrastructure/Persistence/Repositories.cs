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

    public async Task<IReadOnlyList<User>> ListUnderReviewAsync(CancellationToken cancellationToken) =>
        await db.Users
            .Where(user => user.Status == UserStatus.PendingApproval && user.SubmittedAt != null && user.Role != UserRole.Admin)
            .OrderBy(user => user.SubmittedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        await db.Users.Where(user => ids.Contains(user.Id)).ToListAsync(cancellationToken);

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

internal sealed class DocumentRepository(AppDbContext db) : IDocumentRepository
{
    public async Task<IReadOnlyList<Document>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Documents.Where(document => document.UserId == userId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Document>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.Documents.Where(document => userIds.Contains(document.UserId)).ToListAsync(cancellationToken);

    public Task<Document?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Documents.SingleOrDefaultAsync(document => document.Id == id, cancellationToken);

    public void Add(Document document) => db.Documents.Add(document);

    public void Remove(Document document) => db.Documents.Remove(document);
}

internal sealed class CompanyRepository(AppDbContext db) : ICompanyRepository
{
    public Task<Company?> FindAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Companies.SingleOrDefaultAsync(company => company.UserId == userId, cancellationToken);

    public async Task<IReadOnlyList<Company>> ListAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.Companies.Where(company => userIds.Contains(company.UserId)).ToListAsync(cancellationToken);

    public Task<bool> IsTaxNumberTakenAsync(string taxNumber, Guid exceptUserId, CancellationToken cancellationToken) =>
        db.Companies.AnyAsync(company => company.TaxNumber == taxNumber && company.UserId != exceptUserId, cancellationToken);

    public void Add(Company company) => db.Companies.Add(company);
}

internal sealed class DocumentReviewRepository(AppDbContext db) : IDocumentReviewRepository
{
    public async Task<IReadOnlyList<DocumentReview>> ListForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.DocumentReviews
            .Where(review => review.UserId == userId)
            .OrderBy(review => review.ReviewedAt)
            .ThenBy(review => review.DocumentType)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> ListReviewedUserIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        await db.DocumentReviews
            .Where(review => userIds.Contains(review.UserId))
            .Select(review => review.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

    public void Add(DocumentReview review) => db.DocumentReviews.Add(review);
}
