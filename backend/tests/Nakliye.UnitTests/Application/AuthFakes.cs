using Nakliye.Application.Abstractions;
using Nakliye.Application.Auth;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>
/// AuthService'i veritabanı ve kriptografi olmadan test etmek için bellek içi sahte nesneler.
/// Gerçek EF/JWT davranışı entegrasyon testlerinde ayrıca doğrulanır.
/// </summary>
internal sealed class AuthTestContext
{
    public AuthTestContext(bool exposeCode = false)
    {
        Service = new AuthService(
            Users, Otps, RefreshTokens, UnitOfWork, Codes, new PrefixHasher(), Tokens, Sms, Clock,
            new AuthSettings(TimeSpan.FromSeconds(60), TimeSpan.FromDays(30), TimeSpan.FromHours(12), exposeCode));
    }

    public const string Phone = "+905321234567";

    public FakeClock Clock { get; } = new();

    public FakeUserRepository Users { get; } = new();

    public FakeOtpRepository Otps { get; } = new();

    public FakeRefreshTokenRepository RefreshTokens { get; } = new();

    public CountingUnitOfWork UnitOfWork { get; } = new();

    public SequentialCodeGenerator Codes { get; } = new();

    public FakeTokenIssuer Tokens { get; } = new();

    public CapturingSms Sms { get; } = new();

    public AuthService Service { get; }

    /// <summary>Kod isteyip SMS'le gelen kodu döner.</summary>
    public async Task<string> RequestCodeAsync()
    {
        await Service.RequestOtpAsync(Phone, CancellationToken.None);
        return Sms.LastCode!;
    }

    public User AddUser(UserRole role = UserRole.Shipper)
    {
        var user = User.Register(Phone, role, Clock.UtcNow);
        Users.Add(user);
        return user;
    }

    public async Task<Session> LoginAsync()
    {
        var code = await RequestCodeAsync();
        var result = await Service.VerifyOtpAsync(Phone, code, CancellationToken.None);
        return result.Session!;
    }
}

internal sealed class FakeClock : IClock
{
    public DateTimeOffset UtcNow { get; set; } = TestData.Now;

    public void Advance(TimeSpan by) => UtcNow += by;
}

internal sealed class FakeUserRepository : IUserRepository
{
    public List<User> Items { get; } = [];

    public List<DriverProfile> Profiles { get; } = [];

    public Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(user => user.Phone == phone));

    public Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(user => user.Id == id));

    public Task<IReadOnlyList<User>> ListUnderReviewAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<User>>(Items.Where(user => user.IsUnderReview).OrderBy(user => user.SubmittedAt).ToList());

    /// <summary>Belge deposuna bakan testler bunu bağlar (aktif hesabın bekleyen belgesi var mı).</summary>
    public Func<Guid, bool> HasPendingDocuments { get; set; } = _ => false;

    public Task<IReadOnlyList<User>> ListActiveWithPendingDocumentsAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<User>>(Items
            .Where(user => user.Status == UserStatus.Active && user.Role != UserRole.Admin && HasPendingDocuments(user.Id))
            .ToList());

    public Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<User>>(Items.Where(user => ids.Contains(user.Id)).ToList());

    public void Add(User user) => Items.Add(user);

    public void AddDriverProfile(DriverProfile profile) => Profiles.Add(profile);

    public Task<DriverProfile?> FindDriverProfileAsync(Guid driverId, CancellationToken cancellationToken) =>
        Task.FromResult(Profiles.SingleOrDefault(profile => profile.UserId == driverId));
}

internal sealed class FakeOtpRepository : IOtpChallengeRepository
{
    public List<OtpChallenge> Items { get; } = [];

    public Task<OtpChallenge?> FindLatestAsync(string phone, CancellationToken cancellationToken) =>
        Task.FromResult(Items.Where(otp => otp.Phone == phone).MaxBy(otp => otp.CreatedAt));

    public void Add(OtpChallenge challenge) => Items.Add(challenge);
}

internal sealed class FakeRefreshTokenRepository : IRefreshTokenRepository
{
    public List<RefreshToken> Items { get; } = [];

    public Task<RefreshToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken) =>
        Task.FromResult(Items.SingleOrDefault(token => token.TokenHash == tokenHash));

    public Task<IReadOnlyList<RefreshToken>> FindActiveForUserAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<RefreshToken>>(Items.Where(token => token.UserId == userId && token.IsActive(now)).ToList());

    public void Add(RefreshToken token) => Items.Add(token);
}

internal sealed class CountingUnitOfWork : IUnitOfWork
{
    public int SaveCount { get; private set; }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        SaveCount++;
        return Task.CompletedTask;
    }

    public Task ExecuteInTransactionAsync(Func<CancellationToken, Task> work, CancellationToken cancellationToken) => work(cancellationToken);
}

internal sealed class SequentialCodeGenerator : IOtpCodeGenerator
{
    private int _next = 123456;

    public string Generate() => (_next++).ToString(System.Globalization.CultureInfo.InvariantCulture);
}

/// <summary>Özet yerine okunabilir önek: testte saklanan değerin kod olmadığını görmek kolaylaşır.</summary>
internal sealed class PrefixHasher : ISecretHasher
{
    public string Hash(string secret) => "hash:" + secret;

    public bool Verify(string secret, string hash) => Hash(secret) == hash;
}

internal sealed class FakeTokenIssuer : ITokenIssuer
{
    private int _refreshCounter;

    public AccessToken IssueAccessToken(User user, DateTimeOffset now) =>
        new($"access:{user.Id}", now.AddMinutes(15));

    public string IssueRegistrationToken(string phone, DateTimeOffset now) => "reg:" + phone;

    public Task<string?> ReadRegistrationTokenAsync(string token) =>
        Task.FromResult(token.StartsWith("reg:", StringComparison.Ordinal) ? token[4..] : null);

    public string CreateRefreshTokenValue() => $"refresh-{++_refreshCounter}";
}

internal sealed class CapturingSms : ISmsSender
{
    public List<(string Phone, string Code)> Sent { get; } = [];

    public string? LastCode => Sent.Count == 0 ? null : Sent[^1].Code;

    public Task SendOtpAsync(string phone, string code, CancellationToken cancellationToken)
    {
        Sent.Add((phone, code));
        return Task.CompletedTask;
    }
}
