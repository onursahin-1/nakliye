using Microsoft.EntityFrameworkCore;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Listings;
using Nakliye.Application.Notifications;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.Infrastructure.DemoData;

/// <param name="Seeded">false: örnek veri zaten yüklüydü, hiçbir şey yazılmadı.</param>
public sealed record DemoDataResult(bool Seeded, int Users, int Listings, int Jobs);

/// <summary>
/// Şoför, işveren ve yönetici ekranlarının her durumunu dolduran örnek veri (yalnızca geliştirme ve elle test için).
/// Kayıtlar alan nesnelerinin kendi fabrika metotlarıyla, geçmiş tarihli "şimdi" verilerek oluşturulur; böylece iş
/// kuralları (durum geçişleri, süreler, belge kuralları) gerçek akıştakiyle aynı denetlenir. Bildirim metinleri
/// uygulamadaki <see cref="Notifier"/> ile yazılır. Bütün zamanlar yükleme anına göredir: bekleyen talepler ve teklifler
/// gerçek kuraldaki gibi 2 saat içinde düşer.
/// </summary>
public sealed partial class DemoDataSeeder
{
    private readonly AppDbContext _db;
    private readonly IFileStorage _storage;
    private readonly IPlaceDirectory _places;
    private readonly PricingSettings _pricing;
    private readonly SeedClock _clock = new();
    private readonly Notifier _notifier;
    private readonly DateTimeOffset _now;
    private int _photoCount;

    public DemoDataSeeder(AppDbContext db, IFileStorage storage, IPlaceDirectory places, PricingSettings pricing, IClock clock)
    {
        ArgumentNullException.ThrowIfNull(clock);
        _db = db;
        _storage = storage;
        _places = places;
        _pricing = pricing;
        var current = clock.UtcNow.ToUniversalTime();
        _now = new DateTimeOffset(current.Year, current.Month, current.Day, current.Hour, current.Minute, 0, TimeSpan.Zero);
        _notifier = new Notifier(new NotificationRepository(db), _clock);
    }

    private DateOnly Today => DateOnly.FromDateTime(_now.UtcDateTime);

    public async Task<DemoDataResult> SeedAsync(CancellationToken cancellationToken)
    {
        if (await _db.Users.AnyAsync(user => user.Phone == DemoPhones.Marker, cancellationToken))
        {
            return new DemoDataResult(false, 0, 0, 0);
        }

        await using var transaction = await _db.Database.BeginTransactionAsync(cancellationToken);
        await SeedAccountsAsync(cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        SeedMarket();
        await _db.SaveChangesAsync(cancellationToken);
        await SeedJobsAsync(cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        FinishInbox();
        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new DemoDataResult(
            true,
            await _db.Users.CountAsync(cancellationToken),
            await _db.Listings.CountAsync(cancellationToken),
            await _db.Jobs.CountAsync(cancellationToken));
    }

    /// <summary>Yükleme anından <paramref name="hours"/> saat sonrası (eksi: öncesi).</summary>
    private DateTimeOffset H(double hours) => _now.AddHours(hours);

    private DateTimeOffset D(double days) => _now.AddDays(days);

    /// <summary>Bildirimi verilen anda yazdırmak için saati ayarlar.</summary>
    private Notifier Notify(DateTimeOffset at)
    {
        _clock.UtcNow = at;
        return _notifier;
    }

    /// <summary>Panelde "son giriş" görünsün diye girişle açılmış bir oturum kaydı (token'ı kullanılamaz).</summary>
    private void Login(User user, DateTimeOffset at) =>
        _db.RefreshTokens.Add(RefreshToken.Issue(user.Id, $"demo-{Guid.NewGuid():N}", at, TimeSpan.FromDays(30)));

    /// <summary>
    /// Bildirim kutusu: bir günden eski bildirimler okunmuş, yeniler okunmamış. Hepsi gönderilmiş sayılır; telefona
    /// geçmiş tarihli anlık bildirim yağmasın.
    /// </summary>
    private void FinishInbox()
    {
        foreach (var notification in _db.Notifications.Local)
        {
            notification.MarkPushed(notification.CreatedAt);
            if (notification.CreatedAt < D(-1))
            {
                notification.MarkRead(notification.CreatedAt.AddHours(1));
            }
        }
    }

    private sealed class SeedClock : IClock
    {
        public DateTimeOffset UtcNow { get; set; }
    }
}
