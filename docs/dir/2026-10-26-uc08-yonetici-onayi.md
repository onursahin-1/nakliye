# DIR kaydı: UC-08 yönetici onayı

- **Tarih:** 26 Ekim 2026
- **Faz / sprint:** Sprint 2
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Onur ŞAHİN

## Ne için kullanıldı?

- Yönetici paneli ekran taslakları (giriş, onay bekleyen başvurular, başvuru inceleme); ekip taslakları ve 4 kararı onayladı:
  yönetici numaraları sunucu ayarından gelir, karar belge bazında verilir, yönetici oturumu 12 saattir, VKN kontrol hanesi doğrulanır.
  Panelin mobil değil web'de kalması da Faz 2'deki karara göre yeniden onaylandı.
- Backend:
  - yönetici girişi (`/admin/auth/otp/verify`, yalnızca yönetici numarası) ve açılışta yönetici hesabı oluşturma (`Admin:Phones`)
  - `admin` rolüyle korunan onay kuyruğu, başvuru ayrıntısı, şifresi çözülmüş belge dosyası ve karar uç noktaları
  - `ApplicationReview` alan kuralı: bekleyen her belgeye bir karar; hepsi onaylıysa hesap açılır, ret varsa başvuru reddedilir
    ve onaylanan belgeler korunur; süresi dolmuş belge onaylanamaz; gerekçe en az 5 karakter
  - karar denetim kaydı (`document_reviews`), aynı başvuruya eşzamanlı karara iyimser kilit (`users.xmin`)
  - VKN kontrol hanesi (sunucu ve mobil)
- Yönetici paneli (React + Vite): giriş, kuyruk (rol filtresi, 24 saati geçen bekleme işareti), belge görüntüleyici
  (ön/arka yüz, yakınlaştırma, döndürme, PDF), hazır ret gerekçeleri, karar geçmişi, "sıradaki başvuru"
- Birim, entegrasyon ve bileşen testleri (TC-12, TC-13)

## Güvenlik kararları (risk analizi R2, R4, R5, R6)

| Risk | Uygulanan önlem | Test |
| --- | --- | --- |
| R5 Sahte veya başkasına ait belge | Her belge yöneticiden geçer; süresi dolmuş belge onaylanamaz; her karar kim/ne zaman/gerekçe ile silinmeyen kayda yazılır; VKN kontrol hanesi | `ApplicationReviewTests`, `Rejection_ShowsReasonToUser_AndResubmissionComesBackWithHistory`, `VknTests` |
| R2 Yetkisiz işlem | Yönetici uçları `admin` rolü ister (şoför 403, oturumsuz 401); servis kararı verenin aktif yönetici olduğunu ayrıca denetler; yönetici hesabı kayıt ekranından açılamaz | `AdminEndpoints_AreClosedToOtherRoles`, `NonAdmin_CannotDecide` |
| R4 Belge sızması | Dosyalar yalnızca oturumlu API'den, `no-store` başlığıyla gelir; panel dosyayı bellekte geçici adresle gösterir, kapanınca siler | `Admin_ReviewsDocuments_AndApprovingEverything_ActivatesDriver` |
| R6 Token çalınması | Yönetici oturumu 12 saat ve yenilemeyle uzamaz; panelde oturum sekme kapanınca silinir (sessionStorage); yönetici numarası mobil uygulamaya giremez | `AdminSession_IsNotExtendedByRefresh`, `Admin_CannotUseMobileLogin` |
| Çakışma | İki yönetici aynı başvuruya karar verirse ikincisi 409 alır, kararı kaydedilmez | `SecondDecision_OnFinishedApplication_IsConflict`, `ConcurrentDecision_IsReportedAsDecidedByAnotherAdmin` |

## Ekibin katkısı ve doğrulaması

- Taslaklar ve kararlar ekip tarafından onaylandı.
- Ekip dört kararı verdi (yönetici numaraları sunucu ayarından, belge bazında karar, 12 saatlik oturum, VKN kontrol
  hanesi) ve panelin web'de kalmasını yeniden onayladı. Bunların dışında ekipten gelen ayrı bir değişiklik kaydı yok.
- Tüm testler yerelde çalıştırıldı: backend 212 (kapsam %88,4), mobil 110, yönetici paneli 43 test; panel gerçek API ve dosya deposuyla tarayıcıda uçtan uca denendi.

## DIR alanları

Bu kayıt, 11 Kasım YZ kullanım beyanındaki **Paket 7**'nin parçasıdır ("Kod: kayıt, onay, tercihler, ilan ve yük
arama — UC-07, 08, 01, 02, 03"). Paketin altı kaydı (repo iskeleti, UC-07, UC-08, UC-01, UC-02, UC-03) tek puan alır.

**Paket 7 güncellemesi: 28 → 38 → 64.** 11 Kasım beyanında D 4 · I 3 · R 3 → DIR 28 (Bant 2) önerilmişti. 12 Aralık 2026'da
Onur'un teyidiyle I 3'ten 4'e çıktı: UC-02 ilan formu, Onur'un elle testinden sonra yeniden yaptırıldı (5 adım, tek arama
kutusu, saat çarkı, ilan detayı; UC-02 kaydındaki "Revizyon: ilan formu v2" bölümü). D ve R değişmedi.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Kapsamı ve sırayı ben belirledim; kararları ekiple verdik, Claude seçenekleri ve gerekçelerini sundu. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; elle denemede çıkan sorunları düzelttirdim, UC-02 formunu kendi denememden sonra yeniden yaptırdım. |
| Kontrol (R) | 5/5 | Testler yerelde geçti, akışları web'de gerçek API ile denedim. 13 Aralık 2026'da use case sahibi Batuhan UC-03'ü inceleyip akışı denedi (PR #50); R, Onur'un kararıyla 3'ten 5'e çıktı. PR #1–#4 onaysız birleşmişti; diğer kayıtların incelemesi GitHub'da yok. |

**DIR 64/100 (Bant 4).** 0,8 × 4 × 4 × 5 = 64 (13 Aralık 2026, R 3 → 5; önceki: 38, Bant 3; 11 Kasım: 28, Bant 2).

- **İnceleyen:** Meryem CAN, 13 Aralık 2026; aşağıdaki inceleme. GitHub'da PR incelemesi yoktu; kod doğrudan `main`'e yazıldı (`3531a29`), PR #1 onaysız birleşti (23 Kasım 2026), inceleme sonradan yapıldı. D, I, R puanları Onur'un.

## İnceleme: Meryem CAN (13 Aralık 2026)

İnceleme iki parçalı ve UC-02, UC-03 incelemeleriyle aynı yöntemle yapıldı. Kaydın kurallarını koddaki karşılıklarıyla
Claude (Opus 5.5, Claude Code) karşılaştırdı (`main` 4a49683); Meryem akışı yerelde (Mac, Docker Compose + mobilin web
derlemesi + yönetici paneli, Chrome) kendisi denedi. Deneme verisi yalnızca yerel veritabanındaydı (deneme şoförü
"Ahmet Deneme", +90 532 700 00 01).

**Kayıttaki kurallar ve kod (Claude karşılaştırdı):**

| Kural | Sonuç |
| --- | --- |
| Yönetici oturumu 12 saat, yenilemeyle uzamaz | Var (`AdminSessionHours: 12`), test `AdminSession_IsNotExtendedByRefresh` |
| Yönetici uçları yalnızca `admin` rolüne açık | Var, testler `AdminEndpoints_AreClosedToOtherRoles`, `NonAdmin_CannotDecide` |
| Ret gerekçesi en az 5 karakter | Var (`Document.MinReasonLength = 5`) |
| Belge bazında karar; hepsi onaylıysa hesap açılır | Var, testler `ApplicationReviewTests`, `Admin_ReviewsDocuments_AndApprovingEverything_ActivatesDriver` |
| İki yönetici aynı başvuruya karar verirse ikincisi 409 | Var, testler `SecondDecision_OnFinishedApplication_IsConflict`, `ConcurrentDecision_IsReportedAsDecidedByAnotherAdmin` |
| VKN kontrol hanesi | Var, test `VknTests` |

**Uygulamada deneme (Meryem):**

| Adım | Sonuç |
| --- | --- |
| Panele yönetici numarasıyla (555 000 00 00) giriş | Onay kuyruğunda Ahmet Deneme, Şoför, numara maskeli (+90 532 *** ** 01) ✓ |
| Ehliyet onay, SRC gerekçeyle ret | Uygulamada SRC "Reddedildi" ve gerekçe göründü; sekmeye dönünce sayfa yenilemeden güncellendi ✓ |
| SRC yeniden yükleme, panelde onay | Panelde karar geçmişi (önceki ret ve yönetici) göründü, onaylı ehliyet "yeniden incelenmez" diye kilitliydi, dosya "şifreli depodan geçici olarak açıldı", karar seçilmeden "Kararı gönder" pasifti; onaydan sonra uygulamada "Hesabın aktif" ✓ |

Kodun ayrıntısını Meryem okumadı; karşılaştırmayı Claude yaptı. Kayıtta değişen yer yok.
