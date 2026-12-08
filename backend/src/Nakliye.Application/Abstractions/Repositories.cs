using Nakliye.Application.Market;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Application.Abstractions;

public interface IUserRepository
{
    Task<User?> FindByPhoneAsync(string phone, CancellationToken cancellationToken);

    Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>UC-08: incelemeye gönderilmiş ve karar bekleyen başvurular, en eskisi önce.</summary>
    Task<IReadOnlyList<User>> ListUnderReviewAsync(CancellationToken cancellationToken);

    /// <summary>UC-01 4a: sonradan belge yükleyip incelemesini bekleyen aktif hesaplar.</summary>
    Task<IReadOnlyList<User>> ListActiveWithPendingDocumentsAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);

    void Add(User user);

    void AddDriverProfile(DriverProfile profile);

    Task<DriverProfile?> FindDriverProfileAsync(Guid driverId, CancellationToken cancellationToken);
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

/// <summary>Yönetici hesap işlemleri için sorgular ve kişisel verinin silinmesi.</summary>
public interface IAccountRepository
{
    Task<UserPage> SearchAsync(UserSearch search, CancellationToken cancellationToken);

    Task<int> CountActiveAdminsAsync(CancellationToken cancellationToken);

    /// <summary>Eşleşmiş ama tamamlanmamış (veya iptal edilmemiş) işi var mı?</summary>
    Task<bool> HasOpenJobsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// Kullanıcının kişisel verilerini silinmek üzere işaretler: belgeler, araçlar, firma, tercih profili,
    /// oturumlar ve telefonuna gönderilmiş kodlar; yayındaki ilanları iptal edilir. Silinecek dosya anahtarlarını döner.
    /// Değişiklikler <see cref="IUnitOfWork"/> ile kaydedilir.
    /// </summary>
    Task<IReadOnlyList<string>> RemovePersonalDataAsync(User user, CancellationToken cancellationToken);

    /// <summary>Kullanıcının tüm oturumlarını kapatır (askıya almada).</summary>
    Task RevokeSessionsAsync(Guid userId, DateTimeOffset now, CancellationToken cancellationToken);

    Task<IReadOnlyList<AccountEvent>> ListEventsAsync(Guid userId, CancellationToken cancellationToken);

    void AddEvent(AccountEvent accountEvent);
}

/// <param name="Query">Ad, firma unvanı, telefon veya VKN içinde geçen metin.</param>
public sealed record UserSearch(UserRole? Role, UserStatus? Status, string? Query, int Page, int PageSize);

/// <summary>Listede bir kullanıcı; işverende firma bilgisiyle.</summary>
public sealed record UserRow(User User, string? CompanyName, string? TaxNumber);

public sealed record UserPage(IReadOnlyList<UserRow> Items, int Total);

/// <summary>Şoför araçları (UC-01). Şoför başına tek araç tutulur.</summary>
public interface IVehicleRepository
{
    Task<Vehicle?> FindForDriverAsync(Guid driverId, CancellationToken cancellationToken);

    /// <summary>Plaka başka bir şoförün aracında kayıtlı mı?</summary>
    Task<bool> IsPlateTakenAsync(string plate, Guid exceptDriverId, CancellationToken cancellationToken);

    void Add(Vehicle vehicle);

    void Remove(Vehicle vehicle);
}

/// <summary>Yük ilanları (UC-02).</summary>
public interface IListingRepository
{
    void Add(Listing listing);

    /// <summary>İşverenin ilanları, en yenisi üstte.</summary>
    Task<IReadOnlyList<Listing>> ListByShipperAsync(Guid shipperId, CancellationToken cancellationToken);

    Task<Listing?> FindAsync(Guid id, CancellationToken cancellationToken);
}

/// <summary>UC-03 yük pazarı sorgusu (PostGIS ST_DWithin).</summary>
public interface IMarketQuery
{
    /// <summary>
    /// Yayındaki, yükleme aralığı kriterle kesişen ve henüz geçmemiş ilanlar; yükleme yeri başlangıca yakın olan önce.
    /// </summary>
    Task<IReadOnlyList<MarketHit>> SearchAsync(MarketCriteria criteria, CancellationToken cancellationToken);
}
