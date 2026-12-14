# DIR kaydı: Yönetici paneli için sunucu verileri (son giriş, puan, emanet, bugünün kararları)

- **Tarih:** 14 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Berat Kaan TUNALI
- **Dal:** `feature/panel-yonetici-verileri`

## Ne için kullanıldı?

Onur, yönetici panelini B3 tasarımına geçirdi (PR #60). Taslaktaki beş alan için sunucuda veri yoktu ve panelde boş
kaldı. Onur bunları admin API'ye eklememi istedi. YZ'den önce her alan için verinin veritabanında zaten olup olmadığını
bulması, sonra yeni tablo ya da migration gerektirmeden eklemesi istendi.

| Alan (panel) | Uç nokta | Yeni alan | Kaynak |
| --- | --- | --- | --- |
| Son giriş (kullanıcı listesi ve sayfası) | `GET /admin/users`, `GET /admin/users/{id}` | `lastLoginAt` | Telefona gönderilen kodun son başarılı doğrulaması (`OtpChallenges.ConsumedAt`) |
| Kullanıcı puanı (liste ve sayfa) | `GET /admin/users`, `GET /admin/users/{id}` | `ratingAverage`, `ratingCount` | UC-06 puanları; profildeki özetle aynı sorgu (`IRatingRepository.SummarizeAsync`) |
| Emanette (kullanıcı sayfası) | `GET /admin/users/{id}` | `heldInEscrow` | Kullanıcının işveren ya da şoför olduğu, navlunu emanette bekleyen işler |
| Bugün karar, emanetteki toplam (kuyruk) | `GET /admin/summary` (yeni) | `day`, `applicationDecisions`, `disputeDecisions`, `totalDecisions`, `heldInEscrow`, `jobsInEscrow` | Başvuru kararları (`DocumentReviews`), itiraz kararları (`Disputes.DecidedAt`), emanet |
| Kısmi ödeme kaydırıcısı | Değişiklik yok | — | `POST /admin/disputes/{jobId}/decision` zaten `driverAmount` alıyor; kaydırıcının üst sınırı itiraz ayrıntısındaki `driverPayout` |

| Dosya | İçerik |
| --- | --- |
| `backend/src/Nakliye.Application/Abstractions/Repositories.cs` | `IAccountRepository.ActivityAsync`, `UserActivity`, `IAdminSummaryQuery`, `AdminDayCounts` |
| `backend/src/Nakliye.Application/Accounts/` | Liste ve ayrıntıya yeni alanlar; puan özeti |
| `backend/src/Nakliye.Application/Admin/AdminSummaryService.cs` | "Bugün"ü Türkiye saatiyle hesaplayan özet servisi |
| `backend/src/Nakliye.Infrastructure/Persistence/AdminQueries.cs` | Emanet sorgusu ve özet sorgusu |
| `backend/src/Nakliye.Api/Endpoints/AdminEndpoints.cs` | `GET /admin/summary` |
| `backend/tests/` | 3 birim testi, 2 entegrasyon testi |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Son giriş | Yeni sütun yerine son başarılı kod doğrulaması | Veri zaten vardı, migration gerekmedi. Oturum yenileme (refresh) sayılmıyor: "son giriş" kullanıcının kodu girdiği an |
| Emanet | "Hold" var, "Release" ya da "Refund" yok, iş iptal edilmemiş | Normal teslimde şoföre şoför payı aktarılır, platform payı emanette kalmaz; kısmi ödemede hem ödeme hem iade yazılır |
| Bugün | Türkiye saatiyle gece yarısından gece yarısına | Kuyruktaki tarih de Türkiye saatiyle gösteriliyor; sorguya UTC sınırlar gidiyor |
| Başvuru kararı sayısı | Bir başvuruya aynı anda verilen belge kararları tek sayılır | Panelde "karar" bir başvurunun gönderilmesi; belge başına saymak sayıyı şişirirdi |
| Kısmi ödeme | Yeni uç eklenmedi | Mevcut uç tutarı alıyor ve 0 ile şoför payı arasında, iki ondalıkla doğruluyor; kaydırıcı yalnızca arayüz işi |

## Bilinen sınır

- Eşleşmeden sonra iptal edilen işte navlun iadesi ödeme kaydına yazılmıyor (önceden var olan durum). Bu yüzden emanet
  sorgusu iptal edilen işleri ayrıca dışarıda bırakıyor.

## Doğrulama

- Bu ortamda .NET SDK kurulamadığı için derleme ve testler CI'da çalıştırıldı (PR #62). İlk koşuda kod analizi üç kural
  ihlali buldu: `GetAsync`'in karmaşıklığı 13'e çıkmıştı (McCabe sınırı 10), parametre adı `to` (CA1716) ve parametre
  tipi (CA1859). Yeni alanlar ayrı bir yardımcı metoda taşındı, adlar düzeltildi. İkinci koşuda backend (birim 407,
  mimari 4, entegrasyon 105), mobil, panel, SonarCloud, ZAP ve TC-50 geçti.
- Birim: liste ve ayrıntıda yeni alanlar; giriş, puan ve emanet olmayan kullanıcıda boş değerler; "bugün"ün UTC 22:30'da
  Türkiye'deki ertesi güne geçmesi.
- Entegrasyon (gerçek PostgreSQL): kayıt olan şoförün son girişi; emanette bekleyen iş sayılıyor, ödemesi yapılan ve
  iptal edilen iş sayılmıyor; puan ortalaması; bugün verilen başvuru kararı özete yansıyor; özet yalnızca yöneticiye
  açık, diğer rollere 403.
- **İnceleyen:** [ ]
