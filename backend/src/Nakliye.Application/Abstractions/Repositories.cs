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
