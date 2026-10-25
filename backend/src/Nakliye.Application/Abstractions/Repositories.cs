using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Abstractions;

public interface IUserRepository
{
    Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken);

    Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken);

    void Add(User user);

    void AddDriverProfile(DriverProfile profile);
}

public interface IOtpChallengeRepository
{
    /// <summary>Numara için en son oluşturulan kod.</summary>
    Task<OtpChallenge?> FindLatestAsync(string phone, CancellationToken cancellationToken);

    void Add(OtpChallenge challenge);
}

public interface IRefreshTokenRepository
{
    Task<RefreshToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken);

    Task<IReadOnlyList<RefreshToken>> FindActiveForUserAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken);

    void Add(RefreshToken token);
}

/// <summary>Bir istekteki tüm değişiklikleri tek işlemde (transaction) kaydeder.</summary>
public interface IUnitOfWork
{
    /// <summary>Tekil kısıt ihlalinde <see cref="Common.AppException"/> (Conflict) fırlatır.</summary>
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IDocumentRepository
{
    Task<IReadOnlyList<Document>> ListForUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<Document?> FindAsync(Guid id, CancellationToken cancellationToken);

    void Add(Document document);

    void Remove(Document document);
}

public interface ICompanyRepository
{
    Task<Company?> FindAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Vergi numarası başka bir işverende kayıtlı mı?</summary>
    Task<bool> IsTaxNumberTakenAsync(string taxNumber, Guid exceptUserId, CancellationToken cancellationToken);

    void Add(Company company);
}
