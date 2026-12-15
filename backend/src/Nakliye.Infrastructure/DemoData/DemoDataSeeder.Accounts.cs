using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>Hesaplar: yöneticiler, her durumdan işveren ve şoför, belgeler, araçlar ve yük tercihleri.</summary>
public sealed partial class DemoDataSeeder
{
    private User _admin = null!;

    // Onaylı işverenler
    private User _ayse = null!;
    private User _mehmet = null!;
    private User _elif = null!;

    // Onaylı şoförler
    private User _hasan = null!;
    private User _mustafa = null!;
    private User _ali = null!;
    private User _ibrahim = null!;
    private User _emre = null!;

    /// <summary>Geçmişte bir iş yapıp sonra hesabını kapattıran şoför (işler bölümünde silinir).</summary>
    private User _murat = null!;

    private sealed record DriverSpec(
        string Phone,
        string Name,
        string Plate,
        TrailerType Trailer,
        decimal Tons,
        Region[] Regions,
        CargoType[] Cargo,
        int MaxKm,
        int DaysAgo,
        AdrClass[]? Adr = null,
        DateOnly? AdrValidUntil = null);

    private async Task SeedAccountsAsync(CancellationToken cancellationToken)
    {
        _admin = await EnsureAdminAsync(cancellationToken);
        await SeedSecondAdminAsync(cancellationToken);
        await SeedShippersAsync(cancellationToken);
        await SeedDriversAsync(cancellationToken);
        await SeedApplicantsAsync(cancellationToken);
        await SeedSuspendedAsync(cancellationToken);
    }

    /// <summary>Ayardaki yönetici (Admin:Phones) açılışta zaten oluşturuldu; yoksa örnek veri için açılır.</summary>
    private async Task<User> EnsureAdminAsync(CancellationToken cancellationToken)
    {
        var admin = await _db.Users.SingleOrDefaultAsync(user => user.Phone == DemoPhones.Admin, cancellationToken);
        if (admin is null)
        {
            admin = User.CreateAdmin(DemoPhones.Admin, D(-120));
            _db.Users.Add(admin);
        }

        if (admin.Role != UserRole.Admin)
        {
            throw new InvalidOperationException($"{DemoPhones.Admin} yönetici değil; örnek veri yüklenemedi.");
        }

        if (admin.FullName is null)
        {
            admin.SetFullName("Sistem Yöneticisi");
        }

        Login(admin, H(-2));
        return admin;
    }

    /// <summary>Ayardaki yönetici numarası ikinci demo yöneticisiyle aynıysa ya da hesap zaten varsa yeniden açılmaz.</summary>
    private async Task SeedSecondAdminAsync(CancellationToken cancellationToken)
    {
        var exists = _admin.Phone == DemoPhones.SecondAdmin
            || await _db.Users.AnyAsync(user => user.Phone == DemoPhones.SecondAdmin, cancellationToken);
        if (exists)
        {
            return;
        }

        var admin = User.CreateAdmin(DemoPhones.SecondAdmin, D(-60));
        admin.SetFullName("Zeynep Yılmaz");
        _db.Users.Add(admin);
        _db.AccountEvents.Add(AccountEvent.Record(admin.Id, AccountEventType.AdminAdded, _admin.Id, D(-60)));
        Login(admin, D(-3));
    }

    private async Task SeedShippersAsync(CancellationToken cancellationToken)
    {
        _ayse = await ActiveShipperAsync(DemoPhones.ShipperFood, "Ayşe Demir", "Demir Gıda San. ve Tic. A.Ş.", "123456789", 150, cancellationToken);
        _mehmet = await ActiveShipperAsync(DemoPhones.ShipperConstruction, "Mehmet Kaya", "Kaya Yapı Malzemeleri Ltd. Şti.", "234567891", 120, cancellationToken);
        _elif = await ActiveShipperAsync(DemoPhones.ShipperChemicals, "Elif Arslan", "Arslan Kimya Sanayi A.Ş.", "345678912", 95, cancellationToken);
        Login(_ayse, H(-1));
        Login(_mehmet, H(-26));
        Login(_elif, D(-2));
    }

    private async Task SeedDriversAsync(CancellationToken cancellationToken)
    {
        Region[] west = [Region.Marmara, Region.Aegean, Region.CentralAnatolia];
        _hasan = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverCurtain, "Hasan Çelik", "16 MK 482", TrailerType.Curtainsider, 24m, west, [CargoType.GeneralPallet, CargoType.DryFood, CargoType.Fragile], 1_200, 140),
            cancellationToken);
        _mustafa = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverReefer, "Mustafa Yıldız", "34 ABC 123", TrailerType.Reefer, 22m, [.. west, Region.Mediterranean], [CargoType.ColdChain, CargoType.DryFood, CargoType.GeneralPallet], 1_500, 130),
            cancellationToken);
        _ali = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverTanker, "Ali Koç", "06 TK 3344", TrailerType.Tanker, 30m, [Region.Marmara, Region.Mediterranean, Region.CentralAnatolia, Region.Aegean], [CargoType.LiquidBulk], 2_000, 110, [AdrClass.FlammableLiquids, AdrClass.Corrosives], Today.AddYears(2)),
            cancellationToken);

        // ADR belgesi onaylıydı ama süresi 10 gün önce doldu: Belgelerim'de "süresi dolmuş", tercihlerde ADR kapalı.
        _ibrahim = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverFlatbed, "İbrahim Aydın", "35 FL 220", TrailerType.Flatbed, 26m, [Region.Marmara, Region.CentralAnatolia, Region.BlackSea], [CargoType.Oversize, CargoType.GeneralPallet], 900, 400, [AdrClass.Miscellaneous], Today.AddDays(-10)),
            cancellationToken);

        _emre = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverDocumentUpdate, "Emre Polat", "41 EP 707", TrailerType.Curtainsider, 24m, [Region.Marmara, Region.CentralAnatolia, Region.BlackSea], [CargoType.GeneralPallet, CargoType.DryFood, CargoType.HighValue], 1_000, 90),
            cancellationToken);

        // Aktif hesabın sonradan yüklediği ADR belgesi: panelde "Belge güncelleme" olarak bekler.
        await UploadAsync(_emre, DocumentType.Adr, Today.AddYears(3), H(-3), cancellationToken);

        Login(_hasan, H(-1));
        Login(_mustafa, H(-4));
        Login(_ali, H(-7));
        Login(_ibrahim, H(-30));
        Login(_emre, H(-3));

        // İşler bölümünde geçmiş bir iş yapıp hesabını kapattıracak; belge dosyaları zaten silinmiş olacağından depoya yazılmaz.
        _murat = Register(DemoPhones.DriverDeleted, UserRole.Driver, "Murat Bulut", D(-100));
        var license = await UploadAsync(_murat, DocumentType.DriverLicense, Today.AddYears(5), D(-100), cancellationToken, keep: false);
        var src = await UploadAsync(_murat, DocumentType.Src, null, D(-100), cancellationToken, keep: false);
        Approve(_murat, [license, src], D(-100).AddHours(1), D(-99));
    }

    /// <summary>Panelin Başvurular sırası ve mobildeki "onay bekliyor / düzeltme gerekiyor" ekranları.</summary>
    private async Task SeedApplicantsAsync(CancellationToken cancellationToken)
    {
        await SeedDriverInReviewAsync(cancellationToken);
        await SeedDriverResubmittedAsync(cancellationToken);
        await SeedDriverRejectedAsync(cancellationToken);
        await SeedIncompleteAsync(cancellationToken);
        await SeedShipperApplicantsAsync(cancellationToken);
    }

    private async Task SeedDriverInReviewAsync(CancellationToken cancellationToken)
    {
        var driver = Register(DemoPhones.DriverInReview, UserRole.Driver, "Serkan Aksoy", H(-20));
        _db.Vehicles.Add(Vehicle.Register(driver.Id, "41 SA 2077", TrailerType.BoxTrailer, 20m));
        AddPreferences(driver, TrailerType.BoxTrailer, [], [CargoType.GeneralPallet, CargoType.DryFood], [Region.Marmara, Region.BlackSea], 800);
        await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(6), H(-20), cancellationToken);
        await UploadAsync(driver, DocumentType.Src, Today.AddYears(4), H(-19.8), cancellationToken);
        await UploadAsync(driver, DocumentType.Adr, Today.AddYears(2), H(-19.7), cancellationToken);
        driver.SubmitForReview(H(-19.5));
        Login(driver, H(-19.5));
    }

    /// <summary>Ehliyeti reddedilmiş, yenisini yükleyip yeniden göndermiş: panelde karar geçmişi görünür.</summary>
    private async Task SeedDriverResubmittedAsync(CancellationToken cancellationToken)
    {
        var driver = Register(DemoPhones.DriverResubmitted, UserRole.Driver, "Kemal Doğan", D(-4));
        _db.Vehicles.Add(Vehicle.Register(driver.Id, "26 KD 515", TrailerType.Reefer, 21m));
        AddPreferences(driver, TrailerType.Reefer, [], [CargoType.ColdChain, CargoType.DryFood], [Region.CentralAnatolia, Region.Marmara], 1_100);
        var oldLicense = await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(3), D(-4), cancellationToken, keep: false);
        var src = await UploadAsync(driver, DocumentType.Src, null, D(-4), cancellationToken);
        Decide(
            driver,
            [oldLicense, src],
            [
                new DocumentDecision(DocumentType.DriverLicense, false, "Ehliyetin arka yüzü bulanık; sınıf bilgisi okunmuyor. Net bir fotoğraf yükle."),
                new DocumentDecision(DocumentType.Src, true, null),
            ],
            D(-4).AddHours(1),
            D(-3));
        await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(3), H(-23), cancellationToken);
        driver.SubmitForReview(H(-22));
        Login(driver, H(-22));
    }

    private async Task SeedDriverRejectedAsync(CancellationToken cancellationToken)
    {
        var driver = Register(DemoPhones.DriverRejected, UserRole.Driver, "Oğuz Kılıç", D(-2));
        _db.Vehicles.Add(Vehicle.Register(driver.Id, "42 OK 90", TrailerType.Lowbed, 35m));
        AddPreferences(driver, TrailerType.Lowbed, [], [CargoType.Oversize], [Region.CentralAnatolia], 1_500);
        var license = await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(2), D(-2), cancellationToken);
        var src = await UploadAsync(driver, DocumentType.Src, null, D(-2), cancellationToken);
        Decide(
            driver,
            [license, src],
            [
                new DocumentDecision(DocumentType.DriverLicense, true, null),
                new DocumentDecision(DocumentType.Src, false, "SRC belgesinin alt kısmı kesilmiş; belgenin tamamı görünecek şekilde yeniden yükle."),
            ],
            D(-2).AddHours(1),
            H(-3));
        Login(driver, H(-2));
    }

    /// <summary>Kayıt olmuş ama başvurusunu göndermemiş hesaplar.</summary>
    private async Task SeedIncompleteAsync(CancellationToken cancellationToken)
    {
        var driver = Register(DemoPhones.DriverIncomplete, UserRole.Driver, "Tolga Er", H(-5));
        _db.Vehicles.Add(Vehicle.Register(driver.Id, "55 TE 1903", TrailerType.Curtainsider, 24m));
        await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(4), H(-4.5), cancellationToken);
        Login(driver, H(-4.5));

        var shipper = Register(DemoPhones.ShipperNew, UserRole.Shipper, "Selin Aydın", H(-2));
        Login(shipper, H(-2));
    }

    private async Task SeedShipperApplicantsAsync(CancellationToken cancellationToken)
    {
        var inReview = Register(DemoPhones.ShipperInReview, UserRole.Shipper, "Burak Öztürk", H(-8));
        _db.Companies.Add(Company.Create(inReview.Id, "Öztürk Lojistik Hizmetleri Ltd. Şti.", TaxNumber("456789123")));
        await UploadAsync(inReview, DocumentType.TaxCertificate, null, H(-7.8), cancellationToken);
        inReview.SubmitForReview(H(-7.5));
        Login(inReview, H(-7.5));

        var rejected = Register(DemoPhones.ShipperRejected, UserRole.Shipper, "Cem Yurt", D(-3));
        _db.Companies.Add(Company.Create(rejected.Id, "Yurt Tekstil A.Ş.", TaxNumber("567891234")));
        var tax = await UploadAsync(rejected, DocumentType.TaxCertificate, null, D(-3), cancellationToken);
        Decide(
            rejected,
            [tax],
            [new DocumentDecision(DocumentType.TaxCertificate, false, "Vergi levhası eski yıla ait; bu yılın levhasını yükle.")],
            D(-3).AddHours(1),
            D(-1));
        Login(rejected, D(-1));
    }

    /// <summary>Yöneticinin askıya aldığı bir şoför ve bir işveren (girişte gerekçeyi görürler).</summary>
    private async Task SeedSuspendedAsync(CancellationToken cancellationToken)
    {
        var driver = await ActiveDriverAsync(
            new DriverSpec(DemoPhones.DriverSuspended, "Volkan Ateş", "07 VA 4242", TrailerType.BoxTrailer, 20m, [Region.Mediterranean, Region.Aegean], [CargoType.GeneralPallet, CargoType.Fragile], 700, 80),
            cancellationToken);
        Login(driver, D(-2.2));
        Suspend(driver, "Teslim fotoğraflarıyla ilgili şikâyet inceleniyor; inceleme bitene kadar hesap askıda.", D(-2));

        var shipper = await ActiveShipperAsync(DemoPhones.ShipperSuspended, "Gökhan Ersoy", "Ersoy Ticaret Ltd. Şti.", "678912345", 70, cancellationToken);
        Login(shipper, D(-7));
        Suspend(shipper, "Vergi numarası başka bir firmaya ait çıktı; belge doğrulanana kadar askıda.", D(-6));
    }

    private void Suspend(User user, string reason, DateTimeOffset at)
    {
        user.Suspend(reason);
        _db.AccountEvents.Add(AccountEvent.Record(user.Id, AccountEventType.Suspended, _admin.Id, at, reason));
    }

    private User Register(string phone, UserRole role, string name, DateTimeOffset at)
    {
        var user = User.Register(phone, role, at);
        user.SetFullName(name);
        _db.Users.Add(user);
        return user;
    }

    private async Task<User> ActiveShipperAsync(string phone, string name, string company, string vknPrefix, int daysAgo, CancellationToken cancellationToken)
    {
        var at = D(-daysAgo);
        var shipper = Register(phone, UserRole.Shipper, name, at);
        _db.Companies.Add(Company.Create(shipper.Id, company, TaxNumber(vknPrefix)));
        var tax = await UploadAsync(shipper, DocumentType.TaxCertificate, null, at.AddMinutes(20), cancellationToken);
        Approve(shipper, [tax], at.AddHours(1), at.AddHours(5));
        return shipper;
    }

    private async Task<User> ActiveDriverAsync(DriverSpec spec, CancellationToken cancellationToken)
    {
        var at = D(-spec.DaysAgo);
        var driver = Register(spec.Phone, UserRole.Driver, spec.Name, at);
        _db.Vehicles.Add(Vehicle.Register(driver.Id, spec.Plate, spec.Trailer, spec.Tons));
        List<Document> documents =
        [
            await UploadAsync(driver, DocumentType.DriverLicense, Today.AddYears(4), at.AddMinutes(10), cancellationToken),
            await UploadAsync(driver, DocumentType.Src, null, at.AddMinutes(15), cancellationToken),
        ];
        if (spec.Adr is not null)
        {
            documents.Add(await UploadAsync(driver, DocumentType.Adr, spec.AdrValidUntil, at.AddMinutes(20), cancellationToken));
        }

        Approve(driver, documents, at.AddHours(1), at.AddHours(6));

        // UC-01 4a: ADR sınıfı ancak onaylı ve süresi geçmemiş ADR belgesiyle açılır.
        var adr = spec.Adr is not null && spec.AdrValidUntil >= Today ? spec.Adr : [];
        AddPreferences(driver, spec.Trailer, adr, spec.Cargo, spec.Regions, spec.MaxKm);
        return driver;
    }

    private void AddPreferences(User driver, TrailerType trailer, AdrClass[] adr, CargoType[] cargo, Region[] regions, int maxKm)
    {
        var profile = DriverProfile.CreateFor(driver.Id);
        profile.UpdatePreferences(trailer, adr, cargo, regions, maxKm);
        _db.DriverProfiles.Add(profile);
    }

    /// <param name="keep">false: belge kaydedilmez ve dosyası depoya yazılmaz (yerine yenisi yüklenmiş ya da hesap silinmiş).</param>
    private async Task<Document> UploadAsync(User owner, DocumentType type, DateOnly? validUntil, DateTimeOffset at, CancellationToken cancellationToken, bool keep = true)
    {
        var rule = DocumentRules.For(type);
        var files = new List<StoredFile>();
        for (var index = 0; index < rule.MinFiles; index++)
        {
            var bytes = DemoImages.Document(type, index);
            var key = $"documents/{owner.Id:N}/{Guid.NewGuid():N}.png";
            if (keep)
            {
                await _storage.SaveAsync(key, bytes, DemoImages.ContentType, cancellationToken);
            }

            files.Add(new StoredFile(key, DemoImages.ContentType, bytes.LongLength));
        }

        var document = Document.Upload(owner, type, validUntil, files, at);
        if (keep)
        {
            _db.Documents.Add(document);
        }

        return document;
    }

    private void Approve(User user, IReadOnlyList<Document> documents, DateTimeOffset submittedAt, DateTimeOffset decidedAt) =>
        Decide(user, documents, documents.Select(document => new DocumentDecision(document.Type, true, null)).ToList(), submittedAt, decidedAt);

    /// <summary>UC-07 adım 6 ve UC-08: başvuru gönderilir, yönetici karar verir; denetim kaydı ve bildirim yazılır.</summary>
    private void Decide(User user, IReadOnlyList<Document> documents, IReadOnlyList<DocumentDecision> decisions, DateTimeOffset submittedAt, DateTimeOffset decidedAt)
    {
        user.SubmitForReview(submittedAt);
        _db.DocumentReviews.AddRange(ApplicationReview.Decide(user, documents, decisions, _admin.Id, decidedAt));
        Notify(decidedAt).AccountReviewed(user, documentUpdate: false);
    }

    /// <summary>İlk 9 haneye kontrol hanesini ekleyip geçerli bir VKN üretir.</summary>
    private static string TaxNumber(string first9) => first9 + Vkn.CheckDigit(first9).ToString(CultureInfo.InvariantCulture);
}
