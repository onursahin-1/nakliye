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
- [Ekibin gözden geçirdiği ve değiştirdiği noktaları buraya yazın.]
- Tüm testler yerelde çalıştırıldı: backend 212 (kapsam %88,4), mobil 110, yönetici paneli 43 test; panel gerçek API ve dosya deposuyla tarayıcıda uçtan uca denendi.

## DIR alanları

[Dersteki DIR şablonunun alanlarını ve skorunu buraya ekleyin.]
