using Nakliye.Application.Market;
using Nakliye.Application.Ratings;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using NetTopologySuite.Geometries;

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

    /// <summary>
    /// <paramref name="work"/> içindeki bütün kayıtlar tek veritabanı işleminde yapılır; hata olursa hepsi geri alınır.
    /// Para hareketi gibi geri alınamayan bir adım varsa önce durum değişikliği kaydedilir (satır kilitlenir, eşzamanlı
    /// değişiklik çakışma verir), sonra o adım atılır. Böylece çakışan istek para hareket ettirmeden düşer.
    /// </summary>
    Task ExecuteInTransactionAsync(Func<CancellationToken, Task> work, CancellationToken cancellationToken);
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

    /// <summary>
    /// Yönetici paneli için kullanıcı başına son giriş ve emanetteki tutar. Son giriş, kod doğrulamasıyla açılan son
    /// oturumdur (mobil ya da panel); oturum yenilemeleri ve reddedilen girişler (askıdaki hesap, yanlış uygulama)
    /// sayılmaz. Emanetteki tutar, kullanıcının işveren
    /// ya da şoför olduğu, navlunu emanete alınmış, ödemesi ya da iadesi yapılmamış ve iptal edilmemiş işlerin toplamıdır.
    /// </summary>
    Task<IReadOnlyDictionary<Guid, UserActivity>> ActivityAsync(IReadOnlyCollection<User> users, CancellationToken cancellationToken);

    Task<IReadOnlyList<AccountEvent>> ListEventsAsync(Guid userId, CancellationToken cancellationToken);

    void AddEvent(AccountEvent accountEvent);
}

/// <param name="Query">Ad, firma unvanı, telefon veya VKN içinde geçen metin.</param>
public sealed record UserSearch(UserRole? Role, UserStatus? Status, string? Query, int Page, int PageSize);

/// <param name="LastLoginAt">Girişle açılan son oturum; hiç giriş yapmadıysa boş.</param>
/// <param name="HeldInEscrow">Kullanıcının işlerinde emanette bekleyen navlun toplamı (TL).</param>
public sealed record UserActivity(DateTimeOffset? LastLoginAt, decimal HeldInEscrow);

/// <summary>Listede bir kullanıcı; işverende firma bilgisiyle.</summary>
public sealed record UserRow(User User, string? CompanyName, string? TaxNumber);

public sealed record UserPage(IReadOnlyList<UserRow> Items, int Total);

/// <summary>Şoför araçları (UC-01). Şoför başına tek araç tutulur.</summary>
public interface IVehicleRepository
{
    Task<Vehicle?> FindForDriverAsync(Guid driverId, CancellationToken cancellationToken);

    /// <summary>Birden çok şoförün araçları tek sorguda (aracı olmayan şoför listede yer almaz).</summary>
    Task<IReadOnlyList<Vehicle>> ListForDriversAsync(IReadOnlyCollection<Guid> driverIds, CancellationToken cancellationToken);

    /// <summary>UC-10: bu dorse tipinde aracı olan, aktif hesaplı şoförler.</summary>
    Task<IReadOnlyList<Guid>> ListActiveDriverIdsWithTrailerAsync(TrailerType trailer, CancellationToken cancellationToken);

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

    Task<IReadOnlyList<Listing>> ListByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);
}

/// <summary>UC-04 şoför talepleri (ileride UC-10 işveren teklifleri).</summary>
public interface IJobRequestRepository
{
    void Add(JobRequest request);

    Task<JobRequest?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Şoförün bu ilan için talebi (her şoför bir ilana tek kayıt alır).</summary>
    Task<JobRequest?> FindAsync(Guid listingId, Guid driverId, CancellationToken cancellationToken);

    /// <summary>İlana gelen talepler, en eskisi önce.</summary>
    Task<IReadOnlyList<JobRequest>> ListForListingAsync(Guid listingId, CancellationToken cancellationToken);

    /// <summary>Şoförün talepleri, en yenisi önce.</summary>
    Task<IReadOnlyList<JobRequest>> ListForDriverAsync(Guid driverId, CancellationToken cancellationToken);

    /// <summary>Süresi geçmiş ama hâlâ bekleyen talep ve teklifler, en eskisi önce (UC-04 4a, UC-10 6a).</summary>
    Task<IReadOnlyList<JobRequest>> ListOverdueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken);
}

/// <summary>Eşleşmiş işler, durum geçmişi ve emanet hareketleri (UC-04, UC-05).</summary>
public interface IJobRepository
{
    void Add(Job job);

    void AddEvent(JobStatusEvent statusEvent);

    void AddPayment(Payment payment);

    void AddDispute(Dispute dispute);

    /// <summary>İşin itirazı (bir işe en fazla bir itiraz açılır).</summary>
    Task<Dispute?> FindDisputeAsync(Guid jobId, CancellationToken cancellationToken);

    /// <summary>UC-14: yönetici kararı bekleyen itirazlar, en eskisi önce.</summary>
    Task<IReadOnlyList<Dispute>> ListOpenDisputesAsync(CancellationToken cancellationToken);

    Task<Job?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>İşin durum geçmişi, en eskisi önce (UC-12).</summary>
    Task<IReadOnlyList<JobStatusEvent>> ListEventsAsync(Guid jobId, CancellationToken cancellationToken);

    /// <summary>İşin bu türdeki ilk para hareketi (ör. emanete alma kaydı).</summary>
    Task<Payment?> FindPaymentAsync(Guid jobId, PaymentType type, CancellationToken cancellationToken);

    /// <summary>Kullanıcının şoför ya da işveren olduğu işler, en yenisi önce.</summary>
    Task<IReadOnlyList<Job>> ListForUserAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// UC-11 2a (ters yön): devam eden (eşleşmiş, yüklenmiş, yoldaki) ve teslim noktası <paramref name="pickup"/> noktasının
    /// <paramref name="radiusKm"/> çevresinde olan işler; yeni ilanın yükleme aralığı, teslimin başlangıcından teslim
    /// bitişinden <paramref name="window"/> sonrasına kadar olan aralıkla kesişmeli.
    /// </summary>
    Task<IReadOnlyList<Job>> ListReturnLoadCandidatesAsync(
        Point pickup,
        double radiusKm,
        DateTimeOffset pickupFrom,
        DateTimeOffset pickupTo,
        TimeSpan window,
        int limit,
        CancellationToken cancellationToken);

    /// <summary>UC-05 4b: teslim edilmiş ve onay süresi (48 saat) dolmuş işler, en eskisi önce.</summary>
    Task<IReadOnlyList<Job>> ListAutoConfirmDueAsync(DateTimeOffset now, int limit, CancellationToken cancellationToken);

    /// <summary>UC-15: kullanıcının şoför ya da işveren olarak tamamladığı iş sayısı.</summary>
    Task<int> CountCompletedAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// UC-04 2a: şoförün yüklenmemiş, yüklenmiş ya da yoldaki bir işinin yüklemeden teslime kadar olan zamanı
    /// [<paramref name="windowStart"/>, <paramref name="windowEnd"/>) aralığıyla çakışıyor mu?
    /// </summary>
    Task<bool> DriverIsBusyAsync(Guid driverId, DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken);

    /// <summary>
    /// UC-04 2a, NFR-04: şoför için işlem sonuna kadar süren kilit. Aynı şoförü eşleştiren ikinci istek ilki bitene
    /// kadar bekler, sonra <see cref="DriverIsBusyAsync"/> ilkinin işini görür. Yalnızca
    /// <see cref="IUnitOfWork.ExecuteInTransactionAsync"/> içinde çağrılır.
    /// </summary>
    Task LockDriverAsync(Guid driverId, CancellationToken cancellationToken);
}

/// <summary>UC-06 puanları. Her taraf bir işe bir kez puan verir; (iş, puanlayan) tekil indekslidir.</summary>
public interface IRatingRepository
{
    void Add(Rating rating);

    Task<Rating?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>İşe verilmiş puanlar (en fazla iki: şoförün ve işverenin).</summary>
    Task<IReadOnlyList<Rating>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken);

    /// <summary>Kullanıcının aldığı puanlar, en yenisi önce.</summary>
    Task<IReadOnlyList<Rating>> ListForRateeAsync(Guid rateeId, CancellationToken cancellationToken);

    /// <summary>Verilen kullanıcıların ortalama genel puanı ve puan sayısı; puanı olmayanlar listede yer almaz.</summary>
    Task<IReadOnlyList<RatingSummary>> SummarizeAsync(IReadOnlyCollection<Guid> rateeIds, CancellationToken cancellationToken);
}

/// <summary>UC-13 iş yazışmaları.</summary>
public interface IMessageRepository
{
    void Add(Message message);

    /// <summary>İşin mesajları, en eskisi önce.</summary>
    Task<IReadOnlyList<Message>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken);
}

/// <summary>UC-03 yük pazarı sorgusu (PostGIS ST_DWithin).</summary>
public interface IMarketQuery
{
    /// <summary>
    /// Yayındaki, yükleme aralığı kriterle kesişen ve henüz geçmemiş ilanlar; yükleme yeri başlangıca yakın olan önce.
    /// </summary>
    Task<IReadOnlyList<MarketHit>> SearchAsync(MarketCriteria criteria, CancellationToken cancellationToken);

    /// <summary>
    /// Yükleme süresi geçmemiş, işvereni aktif, yayındaki ilanlardan bir sayfa (konumdan bağımsız); sıra en yakın
    /// yükleme önce, eşitlikte kimliğe göre sabit. UC-01: tercih önizlemesindeki "kaç ilan uyuyor" sayısı.
    /// </summary>
    Task<IReadOnlyList<Listing>> ListOpenAsync(DateTimeOffset now, int skip, int take, CancellationToken cancellationToken);
}

/// <summary>Yönetici paneli özeti (kuyruk sayfasındaki "Bugün karar" ve "Emanette").</summary>
public interface IAdminSummaryQuery
{
    /// <summary>[windowStart, windowEnd) aralığında verilen kararlar ve şu an emanette bekleyen tutar. Zamanlar UTC olmalı.</summary>
    Task<AdminDayCounts> CountAsync(DateTimeOffset windowStart, DateTimeOffset windowEnd, CancellationToken cancellationToken);
}

/// <param name="ApplicationDecisions">Başvuru kararları (UC-08); bir başvuruya aynı anda verilen belge kararları tek sayılır.</param>
/// <param name="DisputeDecisions">İtiraz kararları (UC-14).</param>
/// <param name="HeldInEscrow">Emanette bekleyen navlun toplamı (TL).</param>
/// <param name="JobsInEscrow">Navlunu emanette bekleyen iş sayısı.</param>
public sealed record AdminDayCounts(int ApplicationDecisions, int DisputeDecisions, decimal HeldInEscrow, int JobsInEscrow);
