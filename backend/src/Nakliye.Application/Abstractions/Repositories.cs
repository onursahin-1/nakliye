using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Abstractions;

public interface IUserRepository
{
    Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken);

    Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>UC-08: incelemeye gönderilmiş ve karar bekleyen başvurular, en eskisi önce.</summary>
    Task<IReadOnlyList<User>> ListUnderReviewAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);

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

    Task<IReadOnlyList<Document>> ListForUsersAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);

    Task<Document?> FindAsync(Guid id, CancellationToken cancellationToken);

    void Add(Document document);

    void Remove(Document document);
}

public interface ICompanyRepository
{
    Task<Company?> FindAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<Company>> ListAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);

    /// <summary>Vergi numarası başka bir işverende kayıtlı mı?</summary>
    Task<bool> IsTaxNumberTakenAsync(string taxNumber, Guid exceptUserId, CancellationToken cancellationToken);

    void Add(Company company);
}

/// <summary>UC-08 karar denetim kayıtları (R5). Yalnızca eklenir; değiştirilmez, silinmez.</summary>
public interface IDocumentReviewRepository
{
    /// <summary>Başvuru sahibinin geçmiş kararları, en eskisi önce.</summary>
    Task<IReadOnlyList<DocumentReview>> ListForUserAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Verilen kullanıcılardan daha önce karar almış olanlar (yeniden gönderim işareti için).</summary>
    Task<IReadOnlyList<Guid>> ListReviewedUserIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);

    void Add(DocumentReview review);
}
