# DIR kaydı: Yönetici panelinin yeni sunucu verilerine bağlanması (son giriş, puan, emanet, bugünün kararları, kısmi ödeme kaydırıcısı)

- **Tarih:** 15 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `claude/project-thread-0oba6g` (PR #65)
- **Paket:** 22 (README, Faz 5 tablosu)

## Ne için kullanıldı?

B3 panelinde (PR #60) sunucu veri vermediği için beş alan koda girmemişti. Berat Kaan bu verileri admin API'ye ekledi
(PR #62). Meryem, birleşmeden sonra alanların panele bağlanmasını istedi: PR şablonunun bütün başlıkları, DIR kaydı ve
yeni alanlar için test. YZ'den önce #62'nin sözleşmesini (C# kayıtları ve PR açıklaması) okuması, sonra yalnızca panel
tarafını değiştirmesi istendi; sunucuya dokunulmadı.

| Panel alanı | Ekran | Kaynak (PR #62) |
| --- | --- | --- |
| Puan ve Son giriş sütunları | Kullanıcılar listesi | `GET /admin/users`: `ratingAverage`, `ratingCount`, `lastLoginAt` |
| Şeritte "Son giriş" ve "Emanette"; Hesap kartında "Son giriş" ve "Puan" | Kullanıcı sayfası | `GET /admin/users/{id}`: `lastLoginAt`, `heldInEscrow`, `ratingAverage`, `ratingCount` |
| Şeritte "Bugün karar" (başvuru · itiraz) ve "Emanette" (iş sayısıyla) | Onay bekleyen başvurular | `GET /admin/summary` (yeni) |
| Kısmi ödeme kaydırıcısı (tutar alanıyla eş, yüzde göstergesi) | İtiraz kararı | Mevcut `POST /admin/disputes/{jobId}/decision` (`driverAmount`); üst sınır `driverPayout` |

| Dosya | İçerik |
| --- | --- |
| `admin/src/api/types.ts` | `UserListItem` ve `UserDetail`'e yeni alanlar; `AdminSummary` tipi |
| `admin/src/api/summary.ts` | `useAdminSummary` (dakikada bir yenilenir) ve `SUMMARY_KEY` |
| `admin/src/features/review/QueuePage.tsx` | Şeritte "Belge güncelleme" yerine taslaktaki "Bugün karar" ve "Emanette" |
| `admin/src/features/review/api.ts`, `features/disputes/api.ts` | Başvuru ve itiraz kararından sonra özet de yeniden okunur |
| `admin/src/features/accounts/UsersPage.tsx`, `UserPage.tsx`, `texts.ts` | Puan, son giriş ve emanet gösterimi; boş değerler için metinler |
| `admin/src/features/disputes/DisputePage.tsx`, `model.ts`, `index.css` | Kısmi ödeme kaydırıcısı |
| `admin/src/features/review/format.ts` | Şerit için gün ve saati ayıran `splitDateTime` |
| Testler | 15 yeni test (aşağıda) |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Kuyruk şeridi | "Belge güncelleme" bölmesi kaldırıldı, yerine "Bugün karar" ve "Emanette" geldi | Taslaktaki bölmeler bunlardı; "Belge güncelleme" yalnızca yer tutucuydu (PR #60 DIR'i). Belge güncellemesi satırda etiketle görünmeye devam ediyor |
| Özet okunamazsa | Bölmede "–", hata kutusu yok | Kuyruk özetten bağımsız; özet ucundaki bir hata başvuruların incelenmesini durdurmamalı |
| Kararlardan sonra | Başvuru ve itiraz kararı `SUMMARY_KEY`'i de geçersiz kılar | Aksi hâlde "Bugün karar" ve emanet bir dakika eski kalırdı |
| Puanı ve girişi olmayan kullanıcı | "Puan yok", "Hiç giriş yapmadı"; yöneticide puan yerine "–" | Sunucu `null` ve `0` gönderiyor; boş hücre veri eksik gibi görünürdü. Yöneticiler puanlanmaz |
| Kullanıcı sayfası şeridi | Hesap, Son giriş, Emanette, Belge; yöneticide Emanette yerine Kayıt | Kayıt tarihi Hesap kartında zaten var; şerit dört bölmede kaldı |
| Kaydırıcının sınırları | 0 ile `driverPayout` arası; uçlar seçilebilir ama gönderilmez | Sunucu 0 < tutar < şoför payı istiyor; mevcut `formError` aynı uyarıyı veriyor. Uçları kapatmak sınırın nerede olduğunu gizlerdi |
| Kaydırıcının adımı | Tam lira; şoför payı 100 TL'nin altındaysa kuruş | Klavye oklarıyla kuruş kuruş ilerlemek kullanışsız; kuruş gerekiyorsa tutar alanına yazılır, sunucu iki ondalığa kadar kabul ediyor |
| Tutar alanı | Kaldı, kaydırıcıyla aynı değeri gösteriyor | Kesin tutar yazmak isteyen yönetici için; mevcut testler ve erişilebilirlik (klavyeyle yazma) korunuyor |

## Doğrulama

- `npm run lint`, `npm run typecheck`, `npm test` (11 dosya, 89 test) ve `npm run build` yerelde geçti.
- Yeni testler: kullanıcı listesinde puan ve son giriş sütunları (Türkiye saatiyle, gece yarısını geçen giriş dahil),
  puanı ve girişi olmayan kullanıcı, yönetici satırı; kullanıcı sayfasında şerit ve Hesap kartı, boş değerler, yönetici
  hesabı; kuyrukta özetten gelen sayılar ve özet ucu hata verince kuyruğun çalışmaya devam etmesi; kaydırıcının üst
  sınırı, tutar alanını doldurması, kaydırıcıyla gönderilen `driverAmount`, yazılan tutarın kaydırıcıyı taşıması ve şoför
  payının tamamının gönderilmemesi; `ratingText`, `lastLoginText`, `splitDateTime`, `sliderValue`, `sliderStep`,
  `payoutShare` birim testleri.
- Tarayıcıda (1440×900, sahte API yanıtlarıyla) dört ekranın görüntüsü alındı: kuyruk şeridi, kullanıcı listesi,
  kullanıcı sayfası ve koyu karar kartındaki kaydırıcı.
- Gerçek sunucuyla (15 Aralık, Onur ŞAHİN, yerel `docker compose`): dört ekranın hepsi denendi. Kaydırıcıyla bir
  itiraza kısmi ödeme kararı gönderildi; karar kaydedildi ve başvurular şeridindeki "Bugün karar" sayısı arttı. Sorun
  çıkmadı. Bu deneme Meryem'in incelemesindeki "ekranlar yalnızca sahte API yanıtlarıyla denenmiş" notu üzerine yapıldı.
- **İnceleyen:** Meryem CAN (PR #65): kodu inceledi; ekranların gerçek sunucuyla denenmesini istedi.

## Puan (öneri, paket sahibi onaylar)

| D | I | R | Skor | Bant |
| --- | --- | --- | --- | --- |
| 4 | 3 | 4 | 38 | Bant 3 |

- **D 4:** Meryem'in dört maddelik listesi, #62'nin sözleşmesi ve "sunucuya dokunma" kısıtı bağlam olarak verildi.
- **I 3:** Tek turda yapıldı; kararlar (kuyruk şeridi, kaydırıcının uçları) YZ'nin önerisi, henüz bir insan tarafından
  değiştirilmedi.
- **R 4:** Otomatik testler, ekran görüntüleri ve gerçek sunucuyla (yerel `docker compose`) dört ekranın denenmesi;
  kısmi ödeme kararı uçtan uca gönderildi. Meryem CAN'ın bağımsız incelemesi (PR #65) bu denemeyi istedi. 5 değil:
  deneme kayda bağlı bir test senaryosu (TC) olarak yazılmadı.
