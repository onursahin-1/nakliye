using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>
/// İş senaryoları: her iş durumundan en az bir örnek (eşleşti, yükleme noktasında, yüklendi, yolda + gecikme, teslim
/// edildi, itirazda, tamamlandı) ve puan ortalamaları ile profil yorumları için geçmiş işler.
/// </summary>
public sealed partial class DemoDataSeeder
{
    private static readonly Review Great = new(5, 5, 5, 5, "Zamanında geldi, yüke özen gösterdi. Tekrar çalışırım.");
    private static readonly Review Good = new(4, 4, 5, 4, "Sorunsuz bir iş oldu, iletişim iyiydi.");
    private static readonly Review Fine = new(4, 3, 4, 4, null);
    private static readonly Review GoodShipper = new(5, 4, 5, 5, "Yük hazırdı, ödeme hızlı geldi.");
    private static readonly Review SlowShipper = new(3, 2, 4, 4, "Yükleme 3 saat gecikti ama ödeme sorunsuz.");

    private async Task SeedJobsAsync(CancellationToken cancellationToken)
    {
        await SeedActiveJobsAsync(cancellationToken);
        await SeedDisputesAsync(cancellationToken);
        await SeedRecentlyCompletedAsync(cancellationToken);
        await SeedHistoryAsync(cancellationToken);
    }

    /// <summary>Devam eden işler: şoförün "İşlerim" ve işverenin iş ekranı.</summary>
    private async Task SeedActiveJobsAsync(CancellationToken cancellationToken)
    {
        // Eşleşti: yükleme yarın.
        var matched = Match(
            _ayse,
            _emre,
            new Leg("Bursa", "Osmangazi", "Demirtaş OSB, Kahverengi Cd. No: 6", "Ankara", "Etimesgut", "Etimesgut Ayaş Yolu, Lojistik Depo No: 4"),
            DryFoodPallets,
            H(22),
            H(-3));
        Chat(
            matched,
            (_ayse.Id, H(-2.8), "Merhaba Emre Bey, yükleme yarın sabah 2 numaralı rampadan yapılacak."),
            (_emre.Id, H(-2.5), "Tamamdır, 07.30 gibi kapıda olurum."));

        // Teklifle eşleşti, şoför yükleme noktasına vardı.
        var arrived = Match(
            _mehmet,
            _ibrahim,
            new Leg("Eskişehir", "Tepebaşı", "Eskişehir OSB, 20. Cadde No: 3", "Kocaeli", "Başiskele", "Başiskele Liman Yolu, Depo No: 2"),
            new Load(CargoType.Oversize, TrailerType.Flatbed, 24m, null),
            H(-1),
            D(-1),
            offer: true);
        Arrive(arrived, H(-0.5));

        // Yüklendi (fotoğraflı), henüz yola çıkmadı.
        var loaded = Match(
            _elif,
            _ali,
            new Leg("Kocaeli", "Dilovası", "Dilovası OSB, 2. Cadde No: 19", "Adana", "Seyhan", "Hacı Sabancı OSB, Kimya Sk. No: 8"),
            new Load(CargoType.LiquidBulk, TrailerType.Tanker, 26m, null, AdrClass.Corrosives),
            H(-3),
            D(-2));
        Arrive(loaded, H(-2.7));
        await LoadAsync(loaded, H(-1.5), cancellationToken);

        await SeedInTransitAsync(cancellationToken);

        // Teslim edildi, işverenin onayı bekleniyor (48 saatlik süre işliyor).
        var delivered = Match(
            _ayse,
            _mustafa,
            new Leg("Kocaeli", "Gebze", "Gebze Güzeller OSB, Dilek Cd. No: 4", "İzmir", "Bornova", "Pınarbaşı Sanayi, Soğuk Hava Deposu"),
            new Load(CargoType.ColdChain, TrailerType.Reefer, 17m, 26),
            H(-20),
            D(-2.5));
        await DriveAsync(delivered, H(-20), H(-5), cancellationToken);
        Chat(
            delivered,
            (_mustafa.Id, H(-5.2), "Depoya geldim, boşaltma için sıradayım."),
            (_mustafa.Id, H(-4.9), "Teslim ettim, fotoğrafı yükledim. Isı kaydı +4 derecede sabit kaldı."));
    }

    /// <summary>Yolda, gecikme bildirilmiş; teslim noktasından çıkan dönüş yükü şoföre bildirilmiş (UC-11).</summary>
    private async Task SeedInTransitAsync(CancellationToken cancellationToken)
    {
        var job = Match(_ayse, _hasan, new Leg("İstanbul", "Tuzla", "Tuzla Kimya OSB, 3. Cadde No: 2", "Ankara", "Yenimahalle", "Ostim OSB, 1203. Cadde No: 15"), DryFoodPallets, H(-9), D(-1.5));
        Arrive(job, H(-8.7));
        await LoadAsync(job, H(-7.5), cancellationToken);
        StartTransit(job, H(-7));
        ReportDelay(job, H(3), "Bolu Dağı Tüneli çıkışında kaza var, trafik iki saattir durdu.", H(-2));
        Notify(H(-1.8)).ReturnLoadMatch(job, _returnLoad);
        Chat(
            job,
            (_ayse.Id, H(-6.5), "Hasan Bey yolculuk nasıl gidiyor, akşam teslim mümkün mü?"),
            (_hasan.Id, H(-6.3), "Şimdilik sorun yok, Düzce'yi geçtim."),
            (_hasan.Id, H(-0.5), "Tünel çıkışı hâlâ kapalı, tahmini varışı uygulamaya girdim."));
    }

    /// <summary>İtirazlar: yanıt bekleyen, yönetici kararını bekleyen, bugün sonuçlanan ve geçmişte sonuçlananlar.</summary>
    private async Task SeedDisputesAsync(CancellationToken cancellationToken)
    {
        // İşveren itiraz açtı, şoförün yanıtı bekleniyor (48 saat dolmadı).
        var waiting = Match(_mehmet, _hasan, new Leg("Bursa", "İnegöl", "İnegöl OSB, 6. Cadde No: 11", "Ankara", "Sincan", "Sincan 1. OSB, Ahi Evran Cd. No: 40"), new Load(CargoType.Fragile, TrailerType.Curtainsider, 12m, 20), D(-3), D(-4.5));
        await DriveAsync(waiting, D(-3), H(-48), cancellationToken);
        OpenDispute(waiting, _mehmet.Id, DisputeReason.MissingOrDamaged, "Teslimde 3 koli seramikte kırık çıktı. Koliler dıştan sağlam görünüyordu; fotoğrafları mesajla gönderdim.", H(-30));

        // İşveren itiraz açtı, şoför fotoğrafla yanıt verdi: yönetici kararı bekleniyor.
        var answered = Match(_ayse, _ali, new Leg("Adana", "Seyhan", "Hacı Sabancı OSB, Yağ Fabrikası", "İstanbul", "Esenyurt", "Esenyurt Lojistik Merkezi, C Blok"), new Load(CargoType.LiquidBulk, TrailerType.Tanker, 24m, null), D(-6), D(-7));
        await DriveAsync(answered, D(-6), D(-4.5), cancellationToken);
        var dispute = OpenDispute(answered, _ayse.Id, DisputeReason.Delay, "Teslim, aralığın bitişinden 9 saat sonra yapıldı; dolum hattımız yarım gün durdu.", D(-4));
        Chat(
            answered,
            (_ali.Id, D(-5), "Takograf arıza verdi, Pozantı'da servisteyim. Teslim yarın sabaha kalacak."),
            (_ayse.Id, D(-4.95), "Hat bu yağı bekliyor, en geç ne zaman burada olursunuz?"),
            (_ali.Id, D(-4.9), "Servis 4 saat dedi, çıkınca direkt yola devam edeceğim."));
        await RespondAsync(answered, dispute, "Yolda takograf arızası çıktı, servis kaydı fotoğrafta. Gecikmeyi o gün mesajla bildirmiştim.", D(-3.6), cancellationToken);

        // Bugün sonuçlandı: ödemenin tamamı şoföre.
        var today = Match(_mehmet, _mustafa, new Leg("Kocaeli", "Gebze", "Gebze Plastikçiler OSB, 4. Cadde", "Ankara", "Sincan", "Sincan 2. OSB, 9. Cadde No: 1"), new Load(CargoType.GeneralPallet, TrailerType.Reefer, 15m, 24), D(-4.5), D(-5.5));
        await DriveAsync(today, D(-4.5), D(-3.5), cancellationToken);
        var todayDispute = OpenDispute(today, _mehmet.Id, DisputeReason.MissingOrDamaged, "İrsaliyede 24 palet var, depoya 23 palet girdi.", D(-3.3));
        await RespondAsync(today, todayDispute, "24 paletin hepsi rampada sayılarak teslim edildi, teslim fotoğrafında görünüyor.", D(-3), cancellationToken);
        Decide(today, todayDispute, DisputeDecision.FullPaymentToDriver, null, "Teslim fotoğrafında 24 palet açıkça sayılabiliyor; eksik depoda oluşmuş.", H(-2));

        await SeedResolvedDisputesAsync(cancellationToken);
    }

    /// <summary>Geçmişte sonuçlanmış itirazlar: kısmi ödeme, işverene iade ve geri çekilen şoför itirazı.</summary>
    private async Task SeedResolvedDisputesAsync(CancellationToken cancellationToken)
    {
        var partial = Match(_mehmet, _ibrahim, new Leg("Ankara", "Sincan", "Sincan 1. OSB, Fatih Blv. No: 12", "Samsun", "Atakum", "Samsun Merkez OSB, 2. Cadde No: 5"), new Load(CargoType.GeneralPallet, TrailerType.Flatbed, 20m, 22), D(-15), D(-16));
        await DriveAsync(partial, D(-15), D(-14), cancellationToken);
        var partialDispute = OpenDispute(partial, _mehmet.Id, DisputeReason.MissingOrDamaged, "Branda bağlanmadığı için 2 palet çimento yağmurda ıslandı, kullanılamaz.", D(-13.8));
        await RespondAsync(partial, partialDispute, "Yağmur Çorum çıkışında başladı, brandayı ilk dinlenme tesisinde kapattım.", D(-13.5), cancellationToken);
        Decide(partial, partialDispute, DisputeDecision.PartialPayment, decimal.Round(partial.DriverPayout * 0.85m, 2), "Islanan 2 palet şoför sorumluluğunda; bedeli şoför payından düşüldü.", D(-12));
        Rate(partial, _mehmet.Id, new Review(3, 4, 3, 2, "Yüke özen gösterilmedi."), D(-11.5));
        Rate(partial, _ibrahim.Id, new Review(4, 4, 4, 5, null), D(-11));

        var refund = Match(_ayse, _emre, new Leg("İstanbul", "Esenyurt", "Esenyurt Lojistik Merkezi, A Blok", "Samsun", "Atakum", "Samsun Merkez OSB, 7. Cadde No: 2"), DryFoodPallets, D(-23), D(-24));
        await DriveAsync(refund, D(-23), D(-21), cancellationToken);
        var refundDispute = OpenDispute(refund, _ayse.Id, DisputeReason.MissingOrDamaged, "Yük yanlış depoya teslim edilmiş; müşterimiz teslim almadığını bildirdi.", D(-20.9));
        Decide(refund, refundDispute, DisputeDecision.RefundToShipper, null, "Şoför 48 saat içinde yanıt vermedi; teslim adresi ilandakiyle uyuşmuyor.", D(-18.5));
        Rate(refund, _ayse.Id, new Review(1, 2, 1, 1, "Yanlış adrese teslim etti, telefonlara çıkmadı."), D(-18));

        // Uygunsuz bulunup yönetici tarafından gizlenen yorum (UC-06 5a); puan ortalamada kalır.
        Rate(refund, _emre.Id, new Review(1, 1, 1, 1, "Bu firmayla bir daha asla! Yalancılar, adresi kendileri yanlış verdi."), D(-17.5)).HideComment();

        var withdrawn = Match(_elif, _ali, new Leg("İzmir", "Aliağa", "Aliağa Kimya OSB, Petkim Yolu No: 3", "Mersin", "Tarsus", "Tarsus OSB, 3. Cadde No: 14"), new Load(CargoType.LiquidBulk, TrailerType.Tanker, 25m, null, AdrClass.FlammableLiquids), D(-11), D(-12));
        await DriveAsync(withdrawn, D(-11), D(-10), cancellationToken);
        var withdrawnDispute = OpenDispute(withdrawn, _ali.Id, DisputeReason.PaymentDisagreement, "Dolum 6 saat sürdü; bekleme ücretinin navluna ekleneceği konuşulmuştu.", D(-9.9));
        Withdraw(withdrawn, withdrawnDispute, D(-9));
        Chat(withdrawn, (_elif.Id, D(-9.5), "Bekleme ücretini ayrıca havale ettik, itirazı kapatabilir misiniz?"), (_ali.Id, D(-9.1), "Ulaştı, teşekkürler. İtirazı geri çektim."));
        Rate(withdrawn, _elif.Id, Good, D(-8.5));
        Rate(withdrawn, _ali.Id, SlowShipper, D(-8));
    }

    /// <summary>Son 7 günde tamamlanan işler: puan verilmemiş, tek taraflı puanlanmış ve iki taraflı puanlanmış.</summary>
    private async Task SeedRecentlyCompletedAsync(CancellationToken cancellationToken)
    {
        var rated = Match(_ayse, _hasan, new Leg("İstanbul", "Tuzla", "Tuzla Deri OSB, Ana Cadde No: 6", "İzmir", "Bornova", "Işıkkent, Ankara Cd. No: 77"), DryFoodPallets, D(-7), D(-8));
        await DriveAsync(rated, D(-7), D(-6.5), cancellationToken);
        Confirm(rated, _ayse.Id, D(-6.4));
        Chat(rated, (_hasan.Id, D(-6.6), "Bornova'ya girdim, 20 dakikaya depodayım."), (_ayse.Id, D(-6.55), "Rampa hazır, kolay gelsin."));
        Rate(rated, _ayse.Id, Great, D(-6));
        Rate(rated, _hasan.Id, GoodShipper, D(-5.8));

        // İşveren 48 saat yanıt vermedi, teslim otomatik onaylandı; yalnızca işveren puan verdi.
        var auto = Match(_elif, _mustafa, new Leg("Manisa", "Yunusemre", "Manisa OSB, 4. Kısım, Keçiliköy Cd.", "Ankara", "Etimesgut", "Etimesgut Ayaş Yolu, Soğuk Depo No: 1"), new Load(CargoType.ColdChain, TrailerType.Reefer, 18m, 26), D(-6), D(-7));
        await DriveAsync(auto, D(-6), D(-5.4), cancellationToken);
        AutoConfirm(auto);
        Rate(auto, _elif.Id, Good, D(-2));

        // Dün tamamlandı, iki taraf da henüz puan vermedi.
        var unrated = Match(_mehmet, _emre, new Leg("Sakarya", "Adapazarı", "Adapazarı 2. OSB, Kavşak Cd. No: 4", "Ankara", "Yenimahalle", "Ostim OSB, 1453. Cadde No: 2"), new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 19m, 30), D(-2.5), D(-3.5));
        await DriveAsync(unrated, D(-2.5), D(-1.8), cancellationToken);
        Confirm(unrated, _mehmet.Id, H(-20));
    }

    /// <summary>Profil ve panelde puan ortalaması, yorum listesi, salt okunur (30 günü geçmiş) yazışmalar.</summary>
    private async Task SeedHistoryAsync(CancellationToken cancellationToken)
    {
        await CompletedAsync(_ayse, _hasan, new Leg("Bursa", "Nilüfer", "Nilüfer OSB, Mavi Cd. No: 9", "Ankara", "Sincan", "Sincan 1. OSB, Ahi Evran Cd. No: 22"), DryFoodPallets, 34, Great, GoodShipper, cancellationToken);
        await CompletedAsync(_mehmet, _hasan, new Leg("Kocaeli", "Gebze", "Gebze Plastikçiler OSB, 1. Cadde", "Eskişehir", "Odunpazarı", "Eskişehir OSB, 7. Cadde No: 9"), new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 22m, 30), 52, Good, SlowShipper, cancellationToken);
        await CompletedAsync(_elif, _hasan, new Leg("Manisa", "Yunusemre", "Manisa OSB, 2. Kısım", "İstanbul", "Tuzla", "Tuzla Kimya OSB, 1. Cadde No: 14"), new Load(CargoType.DryFood, TrailerType.Curtainsider, 16m, 26), 75, Great, Good, cancellationToken);
        await CompletedAsync(_ayse, _mustafa, new Leg("Adana", "Seyhan", "Hacı Sabancı OSB, Turgut Özal Blv. No: 2", "İstanbul", "Esenyurt", "Esenyurt Lojistik Merkezi, B Blok"), new Load(CargoType.ColdChain, TrailerType.Reefer, 20m, 28), 41, Good, GoodShipper, cancellationToken);
        await CompletedAsync(_mehmet, _mustafa, new Leg("Konya", "Karatay", "Konya Organize Sanayi, 2. Cadde No: 8", "Antalya", "Kepez", "Antalya OSB, 6. Cadde No: 40"), new Load(CargoType.GeneralPallet, TrailerType.Reefer, 15m, 22), 63, Fine, SlowShipper, cancellationToken);
        await CompletedAsync(_elif, _ali, new Leg("Kocaeli", "Dilovası", "Dilovası OSB, 4. Cadde No: 7", "İzmir", "Aliağa", "Aliağa Kimya OSB, Petkim Yolu No: 3"), new Load(CargoType.LiquidBulk, TrailerType.Tanker, 27m, null, AdrClass.FlammableLiquids), 45, Great, Good, cancellationToken);
        await CompletedAsync(_ayse, _ali, new Leg("Hatay", "İskenderun", "İskenderun Liman Sahası, 5. Kapı", "Bursa", "Nilüfer", "Nilüfer OSB, Kırmızı Cd. No: 3"), new Load(CargoType.LiquidBulk, TrailerType.Tanker, 24m, null), 88, Good, GoodShipper, cancellationToken);
        await CompletedAsync(_mehmet, _ibrahim, new Leg("Ankara", "Sincan", "Sincan 1. OSB, Fatih Blv. No: 50", "Kırıkkale", "Yahşihan", "Kırıkkale OSB, 1. Cadde No: 2"), new Load(CargoType.Oversize, TrailerType.Flatbed, 25m, null), 38, Good, Good, cancellationToken);
        await CompletedAsync(_ayse, _emre, new Leg("Balıkesir", "Bandırma", "Bandırma Liman Yolu, Depo No: 7", "İstanbul", "Tuzla", "Tuzla Deri OSB, Ana Cadde No: 6"), DryFoodPallets, 47, Fine, GoodShipper, cancellationToken);
        await CompletedAsync(_elif, _ibrahim, new Leg("Aydın", "Efeler", "Aydın OSB, 3. Cadde No: 8", "Denizli", "Merkezefendi", "Denizli OSB, 1. Cadde No: 26"), new Load(CargoType.GeneralPallet, TrailerType.Flatbed, 18m, 20), 81, Fine, Good, cancellationToken);

        // Askıdaki şoförün askıya alınmadan önceki işi.
        var suspended = _db.Users.Local.Single(user => user.Phone == DemoPhones.DriverSuspended);
        await CompletedAsync(_ayse, suspended, new Leg("Antalya", "Kepez", "Antalya OSB, 22. Cadde No: 2", "İzmir", "Bornova", "Pınarbaşı Sanayi, 3. Sokak No: 1"), new Load(CargoType.Fragile, TrailerType.BoxTrailer, 9m, 16), 30, new Review(2, 2, 3, 1, "Teslimde iki koli ezikti."), GoodShipper, cancellationToken);

        // Hesabını kapattıran şoförün işi: kayıtlar kalır, şoför "silinmiş kullanıcı" görünür.
        await CompletedAsync(_mehmet, _murat, new Leg("Eskişehir", "Tepebaşı", "Eskişehir OSB, 20. Cadde No: 3", "Ankara", "Etimesgut", "Etimesgut Ayaş Yolu, Lojistik Depo No: 4"), new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 18m, 28), 60, Good, Good, cancellationToken);
        _murat.Anonymize(D(-30));
        _db.AccountEvents.Add(AccountEvent.Record(_murat.Id, AccountEventType.Deleted, _admin.Id, D(-30), "Kullanıcı hesabının kapatılmasını istedi."));
    }

    /// <summary>Geçmiş bir iş: ilan, eşleşme, teslim, işveren onayı, kısa yazışma ve iki tarafın puanı.</summary>
    private async Task CompletedAsync(User shipper, User driver, Leg leg, Load load, int daysAgo, Review ofDriver, Review ofShipper, CancellationToken cancellationToken)
    {
        var pickup = D(-daysAgo);
        var job = Match(shipper, driver, leg, load, pickup, pickup.AddDays(-1));
        var deliveredAt = ListingOf(job).DeliveryFrom.AddHours(1);
        await DriveAsync(job, pickup, deliveredAt, cancellationToken);
        Chat(
            job,
            (shipper.Id, pickup.AddHours(-12), "Yarın yükleme için rampayı ayırdık, gelince güvenliğe plakanızı söylemeniz yeterli."),
            (driver.Id, pickup.AddHours(-11), "Tamamdır, sabah oradayım."));
        Confirm(job, shipper.Id, deliveredAt.AddHours(3));
        Rate(job, shipper.Id, ofDriver, deliveredAt.AddHours(8));
        Rate(job, driver.Id, ofShipper, deliveredAt.AddHours(10));
    }

    private Listing ListingOf(Job job) => _db.Listings.Local.Single(listing => listing.Id == job.ListingId);
}
