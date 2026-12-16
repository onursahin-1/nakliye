# Faz 4 · Sistematik test ve kalite güvencesi raporu

- **İlk sürüm:** 21 Kasım 2026 (Faz 3 dönemi), `feature/uc-akis-tamamlama` dalı (UC-01 – UC-15, FR-06, FR-16, NFR-02, NFR-05).
  Hazırlayan Berat Kaan TUNALI (Claude yardımıyla; DIR kaydı `docs/dir/2026-11-21-faz4-test.md`)
- **Faz 5 güncellemesi:** 11 Aralık 2026, `main` dalı (commit `7026824`). Birim, mimari, entegrasyon, Jest, Vitest
  ve kapsam sayıları `main` üzerindeki son CI çalışmasından ([#48422560645](https://github.com/onursahin-1/nakliye/actions/runs/48422560645),
  10 Aralık 01:39 TSİ) alındı. Uçtan uca test `main` push'unda çalışmadığı için Playwright sonucu PR #44'ün
  çalışmasından ([#48830708204](https://github.com/onursahin-1/nakliye/actions/runs/48830708204), 11 Aralık; kod
  `main` + yalnızca paket sabitlemesi);
  testler kategorilere ayrıldı (Bölüm 1.1). Hazırlayan Meryem CAN (Claude yardımıyla; DIR kaydı
  `docs/dir/2026-12-11-faz5-mccabe-test.md`)
- **İlgili belgeler:**
  - [McCabe raporu](mccabe-raporu.md)
  - [Kullanılabilirlik testi protokolü](kullanilabilirlik-testi.md)
  - [Yük testi](../../tools/perf/README.md)
  - [İzlenebilirlik tablosu (gereksinim → use case → test)](izlenebilirlik.md)

## 1. Özet

| Seviye | Araç | Test (21 Kasım) | Test (10 Aralık, `main`) | Sonuç |
| --- | --- | ---: | ---: | --- |
| Birim (Domain + Application) | xUnit | 395 | 403 | Geçti |
| Mimari (katman kuralları) | NetArchTest | 4 | 4 | Geçti |
| Entegrasyon (API + gerçek PostgreSQL/PostGIS) | xUnit + Testcontainers | 99 | 103 | Geçti* |
| Mobil bileşen ve model | Jest + RN Testing Library | 309 | 363 (57 dosya) | Geçti |
| Yönetici paneli | Vitest + Testing Library | 73 | 74 (10 dosya) | Geçti |
| Güvenlik (DAST) | OWASP ZAP API taraması | 120 kural, 699 URL | 120 kural | Geçti ([rapor](guvenlik-taramasi.md)) |
| Yük testi (TC-11) | k6 | 5.827 istek | 6.664 istek (11 Aralık, `main`) | Geçti (p95: 21 Kasım 781 ms · 25 Kasım 1,24 sn · 11 Aralık 836 ms) |
| Kullanılabilirlik (NFR-05) | Gözlem + SUS | — | — | Yapılmadı (protokol hazır) |
| Uçtan uca (TC-50) | Playwright · mobilin ve yönetici panelinin web derlemesi + Docker Compose ile gerçek sunucu | 7 senaryo | 7 senaryo, 6 dosya (11 Aralık, PR #44, 5,9 dk) | Geçti |
| Telefonda uçtan uca | Elle protokol | — | SignalR için 4 adım, 2 kişi, 4 cihaz (9 Aralık); tam protokol 21 + 5 adım, 2 iPhone (16 Aralık) | Geçti, iOS ([Bölüm 1.1](#11-test-kategorileri-faz-5)) |

Birim kapsamı 10 Aralık'ta satır %91,96, dal %85,29 (21 Kasım: %91,8 ve %85,3).

\* Entegrasyon sayısı TC-07 (3 durum), TC-08, TC-10, FR-16 (TC-56), OSRM (TC-58) ve NFR-02 (TC-60) ile birlikte. PR #20 CI'ında 99/99 geçti; 76 ucun hepsi en az bir testte çağrılıyor (TC-71); birim kapsamı satır %91,8, dal %85,3.

Her PR'da çalışan kalite kapıları: derleme, 0 uyarı, McCabe ≤ 10, kapsam ≥ %70 (K7), her ucun entegrasyon testi (TC-71), uçtan uca test (TC-50), bağımlılık güvenliği (K8),
mimari testleri, lint ve bütün testler. Bir adım kırmızıysa PR birleştirilmez.

## 1.1 Test kategorileri (Faz 5)

Hangi testin hangi kalite özelliğini ölçtüğünü göstermek için testler ISO/IEC 25010 kalite özelliklerine göre
gruplandı. Sayılar 10 Aralık `main` CI çalışmasından (Playwright: 11 Aralık, PR #44); elle testlerde kişi ve cihaz sayısı ayrıca yazıldı.

**A. Fonksiyonel testler (otomatik, her PR'da)**

| Tür | Ne işe yarar | Sayı |
| --- | --- | ---: |
| Birim (xUnit) | Domain kuralları ve uygulama servisleri tek başına: sınır değer, denklik, durum geçişi (TC-01–TC-48 çoğu) | 403 |
| Mimari (NetArchTest) | Katman bağımlılık kuralları (Domain → hiçbir şey, Application → Domain) | 4 |
| Entegrasyon (xUnit + Testcontainers) | API uçları gerçek PostgreSQL/PostGIS ile: yetki, 404/403/409, PostGIS yarıçap sorgusu, bildirim akışı, SignalR kanalı | 103 |
| Mobil (Jest + RN Testing Library) | Ekran durumları, form kuralları, çevrimdışı kuyruk, SignalR istemcisi | 363 (57 dosya) |
| Yönetici paneli (Vitest) | Başvuru ve itiraz karar ekranları, metinler | 74 (10 dosya) |
| Uçtan uca (Playwright, TC-50) | Kullanıcı yolculukları web derlemesinde gerçek sunucuyla: şoför, işveren, iki telefon, itiraz, panel başvurusu, teklif ve düzenleme | 7 senaryo |

**B. Fonksiyonel olmayan testler**

| Kalite özelliği | Test | Ne ölçer | Sonuç |
| --- | --- | --- | --- |
| Performans verimliliği (NFR-01) | TC-11, k6 (`perf.yml`) | 10.000 ilan, 50 eşzamanlı kullanıcı, 60 sn yük araması; hedef p95 < 2 sn | 21 Kasım p95 781 ms (5.827 istek); 25 Kasım `main` p95 1,24 sn (4.326 istek); 11 Aralık `main` p95 836 ms (6.664 istek), hata %0 |
| Güvenlik (NFR-02, NFR-03) | TC-63 OWASP ZAP; TC-10, TC-48, TC-60, TC-70 entegrasyon; K8 bağımlılık denetimi; SonarCloud | Enjeksiyon/XSS taraması, eşleşme öncesi telefon gizliliği, güvenlik başlıkları, her ucun yetki istemesi, bilinen açıklı paket | ZAP 120/120; testler geçiyor |
| Güvenilirlik (NFR-04) | TC-03, TC-67, TC-74 | Aynı anda iki onay/eşleşme → tek iş, tek ödeme; bağlantı kopunca tekrar deneme para hareket ettirmez | Geçti |
| Bakım yapılabilirlik (NFR-06) | CA1502 + ESLint `complexity`, K7 kapsam, mimari testleri | McCabe ≤ 10, kapsam ≥ %70, katman kuralları | 0 aşım ([McCabe](mccabe-raporu.md)); kapsam %91,96 |
| Etkileşim yeteneği (NFR-05) | TC-59 (otomatik), TC-49 (elle) | 44 px dokunma hedefi; 3 dakikada iş bulma | TC-59 geçti; TC-49 yapılmadı |
| Taşınabilirlik (NFR-07) | Elle keşif testi (C bölümü) | Android 10+ ve iOS 16+ | Ekip üyelerinin telefonlarında (5 iPhone, iOS 18 ve 27 dahil; 1 Android, Samsung Galaxy A35) elle denendi; 16 Aralık'ta tam uçtan uca protokol iOS 27.2.1 ve 27.3'te kayıtlı olarak geçti; Android'de kayıtlı protokol denemesi yok |

**C. Elle testler**

| Test | Kim | Cihaz | Sonuç |
| --- | --- | --- | --- |
| SignalR gerçek cihaz testi (9 Aralık, TC-75 kapsamı) | 2 kişi, birbirinden bağımsız (Meryem CAN; yaklaşık 1 saat sonra Onur ŞAHİN) | 4: iPhone 13 + MacBook Pro M4 Pro (Meryem); iPhone 17 Pro + Monster dizüstü bilgisayar (Onur). Telefonda Expo Go'da işveren, bilgisayarda web derlemesinde şoför | İki testte de 4/4 adım geçti ([DIR](../dir/2026-12-09-signalr-anlik-olaylar.md)); Onur'un sonucu Meryem'in beyanıyla (12 Aralık) |
| Telefonda uçtan uca protokol ([uctan-uca-testi.md](uctan-uca-testi.md)), 16 Aralık | 2 kişi, birbirinden bağımsız (Meryem CAN, Onur ŞAHİN); ön oturum iki iOS simülatöründe | iPhone 13, iOS 27.2.1 (Meryem); iPhone 17 Pro, iOS 27.3 (Onur); sunucu ve panel her birinin kendi bilgisayarında | İki denemede de 21/21 ana adım ve 5/5 itiraz ve panel adımı geçti; uçak modundan sonra bekleyen adım 1–2 sn'de karşı tarafa düştü. Simülatör ön oturumunda 6/21 adım arayüzden doğrulandı, 0 hata |
| TC-49 kullanılabilirlik ([kullanilabilirlik-testi.md](kullanilabilirlik-testi.md)) | 5 katılımcı planlı | Telefonda Expo Go | Uygulanmadı |
| Ekip içi elle keşif testi (exploratory) | Ekip üyeleri | 6 telefon, 5 iPhone ve 1 Android: iPhone 13 (Meryem CAN), iPhone 17 Pro (Onur ŞAHİN), iPhone 11, iOS 27 (Batuhan KÖKSAL), iPhone 11 (Berat Kaan TUNALI), iPhone XR, iOS 18 (Kazım Mert GÜVENDİK; Expo Go), Samsung Galaxy A35 (Ebubekir ÇAVDAR). Web derlemesi üyelerin kendi bilgisayarlarında: MacBook Pro M4 Pro (macOS), Monster dizüstü, Windows 10 Pro, Windows 10 ve Windows 11 bilgisayarlar | Mobil ve web ekranları çalışmaya başladığından beri her yeni ya da değişen özellikte ve hata aramak için tekrarlandı: mesajlaşma, düğmeler, ilan yükleme, belge yükleme, onay akışları. Bulunan sorunlar ve kullanılabilirlik gözlemleri arayüz değişikliklerine yol açtı. Adım, tarih ve sonuç kaydı tutulmadı (Meryem CAN'ın beyanı, 12 Aralık 2026) |

Ekip içi keşif testleri cihaz çeşitliliği sağladı ama adım ve sonuç kaydı tutulmadığı için tekrarlanabilir bir test
sayılmaz; yapılandırılmış telefon testi için [uctan-uca-testi.md](uctan-uca-testi.md) protokolü uygulanmalı ve sonuç
tablosuna cihaz modeli ve işletim sistemi sürümüyle yazılmalı. Bu protokol 16 Aralık'ta iki iPhone'da uygulandı (yukarıda).

## 2. İzlenebilirlik matrisi

**Durum:** ✓ otomatik test geçiyor · ◐ protokol hazır, uygulanmadı · ○ planlı

| TC | UC / gereksinim | Teknik | Durum | Test (sınıf / dosya) |
| --- | --- | --- | --- | --- |
| TC-01 | UC-04, FR-11 | Sınır değer: platform komisyon oranı (−0,01 · 0 · 0,10 · 0,11) | ✓ | `JobTests` |
| TC-02 | UC-04 | Denklik (navlun 0, −100) | ✓ | `JobTests` |
| TC-03 | UC-04, NFR-04 | Kara kutu: aynı ilana iki eşleşme | ✓ | `MatchingServiceTests`, `TwoApprovalsAtTheSameTime_OnlyOneMatchIsCreated` |
| TC-04, 05 | UC-05 | Durum geçişi | ✓ | `JobTests` |
| TC-06 | UC-07 3a | Sınır değer (2/3/4 hatalı OTP) | ✓ | `UserAndAuthTests`, `AuthServiceTests`, `AuthEndpointsTests` |
| **TC-07** | UC-03, FR-07 | Sınır değer: 49,9 · 49,999 · 50,1 km (PostGIS, WGS84) | ✓ | `TC07_RadiusBoundary_50Km` |
| **TC-08** | UC-03, UC-04, FR-08 | Denklik: ADR belgesi olmayan şoför, ADR'li ilan | ✓ | `TC08_DriverWithoutAdr_DoesNotGetAnAdrListing` |
| TC-09 | UC-06, FR-14 | Aynı işe ikinci puan | ✓ | `RatingServiceTests`, entegrasyon |
| **TC-10** | NFR-03, R4 | Güvenlik: eşleşmeden önce 10 uçta telefon yok | ✓ | `TC10_NoPhoneNumberBeforeMatching` |
| **TC-11** | NFR-01 | Yük: 10.000 ilan, 50 eşzamanlı arama, p95 < 2 sn | ✓ | `tools/perf/search.js`, iş akışı `perf.yml` |
| TC-12 – 14 | UC-08, R5, FR-20 | Kara kutu, güvenlik, durum | ✓ | `AdminReviewServiceTests`, `AdminEndpointsTests`, `AdminAccountEndpointsTests` |
| TC-15 | UC-01 | Denklik (dorse–yük uyumu, plaka) | ✓ | `PreferencesServiceTests` |
| TC-16, 17 | UC-02 | Sınır değer (en kısa süre), denklik (il/ilçe arama) | ✓ | `ListingServiceTests`, `ListingEndpointsTests`; mobil `NewListingScreen.test`, `scheduleModel.test` |
| TC-18 | UC-07 | Durum: rol değişince ana ekran | ✓ | mobil `routing.test` (şoförden işverene geçiş) |
| TC-19 | UC-03 | Denklik: uygun / uymayan ilan | ✓ | `MarketServiceTests`, `MarketEndpointsTests` |
| TC-20 – 28 | UC-04 | Talep, geri çekme, onay, ret, süre | ✓ | `MatchingServiceTests` |
| TC-29 – 35 | UC-05, UC-12, FR-11 | Durum geçişi, 48 saat otomatik onay; emanetteki ödeme yalnızca teslim onayında serbest kalır, onaydan önce ve itirazda para hareket etmez | ✓ | `DeliveryServiceTests` |
| TC-36 | UC-06 | Sınır değer: 7 gün, 7 gün + 1 dk; puan 0/6; yorum 1000/1001 | ✓ | `RatingServiceTests` |
| TC-37 | UC-06 | Misilleme önlemi: karşı tarafın puanı gizli | ✓ | `ReceivedRating_StaysHidden_UntilTheUserRates` |
| TC-38 | UC-09 | UC-02 kuralları düzenlemede; eşleşmiş ilan 409 (1a) | ✓ | `ListingRevisionTests` |
| TC-39 | UC-09 | Bekleyen talep yeniden onaya düşer, şoför yeniden gönderir | ✓ | `ListingRevisionTests`, entegrasyon |
| TC-40 | UC-10 | İlk kabul eden eşleşir, diğer teklifler geri çekilir (4a) | ✓ | `OfferServiceTests` |
| TC-41 | UC-10 | Sınır değer: teklif 2 saat, 2 saat + 1 dk | ✓ | `Offer_ExpiresAfterTwoHours` |
| TC-42 | UC-11 | Dönüş yükleri yakınlık sırası; uzak ve uymayan yok | ✓ | `ReturnLoads_*` |
| TC-43 | UC-13 | Sınır değer: 30 gün, 30 gün + 1 dk salt okunur; mesaj 2000/2001 | ✓ | `MessageServiceTests` |
| TC-44 | UC-13 3a | Denklik: IBAN / "elden" / sıradan mesaj | ✓ | `PaymentDetails_TriggerAWarning` |
| TC-45 | UC-14, R3 | Üç karar türünde tutar dağılımı; kısmi tutar sınırları | ✓ | `DisputeServiceTests`, panel `model.test` |
| TC-46 | UC-14 4a | Sınır değer: yanıt yoksa 47:59 red, 48:00 karar | ✓ | `WithoutAnAnswer_TheAdminWaits48Hours` |
| TC-47 | UC-14 | Çift karar ve çift ödeme yok | ✓ | `SecondDecision_IsConflict_AndPaysNothingMore` |
| TC-48 | UC-15, NFR-03 | Profilde telefon ve plaka yok (sözleşme testi) | ✓ | `ProfileContract_HasNoContactFields` |
| TC-49 | NFR-05 | Kullanılabilirlik: 3 dk içinde iş bulma | ◐ | `kullanilabilirlik-testi.md` |
| TC-50 | Uçtan uca | Yedi senaryo, gerçek sunucu, veritabanı ve dosya deposuyla; ekranlar web derlemesinde: (1) şoför kayıttan puana; (2) işveren kayıt, vergi levhası PDF, 5 adımlı ilan sihirbazı, talep onayı, teslim onayı, puan; (3) iki telefon aynı anda: iki yönlü mesaj, varış, bağlantısızken "Yola çıktım" ve bağlantı gelince cihaz saatiyle gönderim, gecikme, teslim, onay, bildirimler; (4) itiraz: işveren itiraz eder, şoför yanıtlar, yönetici panelde yazışma ve fotoğrafı görüp kısmi ödeme kararı verir; (5) panelden başvuru reddi, şoförün telefonda gerekçeyi görüp düzeltmesi, onay ve hesabın açılması; (6) teklif: işveren uygun şoföre teklif gönderir, şoför kabul eder; (7) ilan düzenleme (talep yenilenmeye düşer, şoföre bildirim) ve iptal | ✓ | `e2e/tests/*.spec.ts` (CI: `e2e.yml`); telefona özgü kısımlar (gerçek kamera, anlık bildirim, iOS/Android) [elle protokol](uctan-uca-testi.md) |
| TC-51 | FR-16, UC-02 adım 9 | Denklik: uygun / pasif / dorsesi uymayan şoför → yalnız uygun olana bildirim | ✓ | `NewListing_NotifiesOnlyFittingDrivers` |
| TC-52 | FR-16, UC-04 | Talep işverene, onay şoföre, diğer talep sahibine "başka şoförle eşleşti" | ✓ | `RequestAndApproval_NotifyTheRightParties` |
| TC-53 | FR-16, UC-10 | Teklif şoföre; ret ve kabul işverene | ✓ | `Offers_NotifyDriver_ThenShipper` |
| TC-54 | FR-16, UC-05, UC-06 | Durum geçişi: yüklendi/yolda/teslim; ödeme + puanlama çağrısı; 48 saat otomatik onay | ✓ | `DeliverySteps_ThenConfirmation_*`, `AutoConfirmation_*` |
| TC-55 | FR-16, UC-14, UC-13 | İtiraz bildirimleri; mesaj bildirimi yığılmaz, içerik bildirime girmez (NFR-03) | ✓ | `Dispute_Notifies*`, `Messages_DoNotPileUp_*` |
| TC-56 | FR-16, NFR-08 | Uçtan uca (gerçek DB): ilan → talep → onay → kutu + push kuyruğu; R2 sahiplik | ✓ | `Notifications_FollowTheMatch_AndReachThePhone`, `Notifications_AreOwnedByTheirUser` |
| TC-57 | FR-16 | Gönderim kuyruğu: her cihaza bir kez, hata → yeniden deneme, 1 saatten eski atlanır, kayıtsız token silinir | ✓ | `NotificationServiceTests` (`Dispatch_*`) |
| TC-58 | FR-06, NFR-08 | Denklik ve hata yedeği: OSRM yanıtı ve önbellek, 5 bozuk yanıt türü, ulaşılamayan/yavaş sunucu → kuş uçuşu yedeği; iptal yutulmaz | ✓ | `OsrmRouteDistanceTests` |
| TC-59 | NFR-05 | Statik denetim: her dokunulabilir öğe ≥ 44 px (yükseklik + iç boşluk + hitSlop) | ✓ | mobil `touchTargets.test.ts` |
| TC-60 | NFR-02 | Güvenlik: başlıklar her yanıtta; geliştirme dışında HTTP → HTTPS (307) ve HSTS | ✓ | `SecurityHeaders_*`, `OutsideDevelopment_*` |
| TC-61 | UC-06 5a | Yönetici gizlenmiş yorumu görür, gizler (puan ortalamada kalır) ve geri açar; şoföre 403 | ✓ | `Moderation_ListsHiddenComments_AndCanRestoreThem`, entegrasyon, panel `UserPage.test` |
| TC-62 | UC-12, UC-13, R2 | Fotoğraf yalnızca oturum token'ıyla açılır; başarısız ilk denemede oturum bir kez yenilenir | ✓ | mobil `PhotoButton.test` |
| TC-63 | NFR-02, NFR-03 | DAST: oturum açmış kullanıcı olarak tüm uçlara pasif + aktif tarama; enjeksiyon/XSS/dizin geçişi/XXE = FAIL | ✓ | `security.yml` (ZAP 120/120) |
| TC-64 | UC-04 4a, UC-10 6a, UC-05 4b | Sınır değer ve zaman: süre dolmadan 1 dk önce dokunulmaz, sonra talep/teklif düşer ve karşı tarafa bildirilir; teslim kimse açmadan onaylanır, ikinci turda tekrar ödenmez | ✓ | `DeadlineAndProgressTests` (3) |
| TC-65 | UC-12 adım 1, 3a | Varış bir kez ve yüklemeden önce; gecikme: tahmini varış şimdi/geçmiş, 7 gün + 1 dk, neden 4/301 karakter red; teslimden sonra 409; işveren görür | ✓ | `DeadlineAndProgressTests` (3), entegrasyon, mobil `JobProgress.test` |
| TC-66 | UC-05 adım 5 | Makbuz yalnızca tamamlanan işte; itirazla bitende karar tutarları (kısmi, iade) | ✓ | mobil `JobProgress.test` |
| TC-67 | NFR-04 | Eşzamanlılık: aynı anda iki "Teslimi onayla" → bir 200, bir 409, tek ödeme kaydı | ✓ | `TwoConfirmationsAtTheSameTime_ReleaseThePaymentOnce` |
| TC-68 | UC-11 1a/2a, FR-16 | Denklik ve sınır: devam eden işin teslim noktasından ve teslimden sonra çıkan ilan o işin şoförüne "dönüş yükü" bildirimi olur (iş kimliğiyle); aynı ilan için ayrıca "uygun yük" gitmez; teslimden 4 gün sonra yüklenecek ilan dönüş yükü sayılmaz; işi olmayan uygun şoför "uygun yük" alır | ✓ | `NotificationTests`, entegrasyon (PostGIS), mobil `targets.test` |
| TC-69 | UC-12 4a | Sınır değer ve durum: bağlantısız adım cihazdaki zamanıyla kuyruğa girer, ekran sıradaki adımı gösterir; bağlantı gelince sırayla gönderilir. Cihaz saati +5 dk kabul, +5 dk 1 sn red; 24 saat + 1 sn red; son kayıttan önceki zaman red; 48 saat sunucunun aldığı andan sayılır; sunucu reddederse o işin kalan adımları düşer ve neden gösterilir | ✓ | `DeadlineAndProgressTests` (2), entegrasyon, mobil `offlineQueue.test` (3), `JobActions.test` |
| TC-70 | NFR-02, R2 | Beyaz kutu: uygulamadaki her uç (açık liste dışında) yetkilendirme istiyor; yeni uç eklenince test kırılır | ✓ | `EveryEndpoint_RequiresAuthorization_ExceptTheAllowList` |
| TC-71 | UC-04, UC-10, UC-11, UC-13, UC-14 | Kara kutu, gerçek veritabanı: entegrasyon testinde hiç çağrılmamış 7 uç (talep reddi, teklif reddi, dönüş yükü listesi, mesaj fotoğrafı, yöneticinin itirazdaki yazışması ve fotoğrafı, itirazı geri çekme); yanlış taraf 403/404, reddedilen talep ve teklif sonradan kabul edilemez (409) | ✓ | `MatchingEndpointsTests.Remaining`, `ListingFromTheDeliveryPoint_NotifiesTheDriverAsAReturnLoad`; CI kapısı `tools/metrics/endpoint_coverage.py` |
| TC-72 | UC-03 1a | Denklik: konum izni verilmedi → uygulama durmaz, "Nereden yük almak istiyorsun?" ile il/ilçe seçtirir; "Konumum" seçeneği kapalı; seçilen ilçeyle arama yapılır | ✓ | mobil `MarketScreen.test` (*asks for a province or district when location is not allowed*) |
| TC-73 | UC-12 4a | Durum: bağlantısız kaydedilen adımlar uygulama arka planda kapatılınca kaybolmaz; sonraki açılışta cihaz deposundan aynı sırayla ve cihaz zamanıyla gönderilir, gönderilenler depodan silinir (telefonda; web'de kuyruk kalıcı değil) | ✓ | mobil `offlineQueue.test` (*keeps the waiting steps when the app is killed…*) |
| TC-74 | UC-10 adım 6, NFR-04 | Hata durumu: teklif kabulünde bağlantı koptu. Şoför hata metnini görür, teklifte kalır, yeniden dener. Sunucuda kabul tamamlanmışsa tekrar aynı işi döndürür (süre dolmuş olsa bile); ikinci iş ya da ikinci emanet yok; başka şoför 404 | ✓ | `AcceptingTheSameOfferAgain_AfterALostResponse_ReturnsTheSameJob_AndMovesNoMoney`, `Shipper_OffersTheJob_AndTheDriverAccepts` (entegrasyon), mobil `OfferScreens.test` (H28) |
| TC-75 | FR-16, UC-13, NFR-03, R2 | Durum + güvenlik, gerçek veritabanıyla: anlık olay kanalı (SignalR, `/hubs/olaylar`). Kayıttan sonra yalnızca ilgili kullanıcıya içeriksiz sinyal gider (talep → işveren, mesaj → karşı taraf, başka kullanıcıya gitmez); token'sız bağlantı 401. Mobil: el sıkışma, sinyal, ping, kopunca artan aralıkla yeniden bağlanma, çıkışta kapanma; kanal açıkken yoklama 2 dk'ya iner | ✓ | `MatchingEndpointsTests.Realtime` (entegrasyon), mobil `realtime/__tests__` (protocol, connection, useRealtime) |
| TC-76 | UC-02, FR-06 | Sınır değer ve denklik: önerilen fiyat km başı ücret ve aralıkla hesaplanıp 10'a yuvarlanır; ADR ek ücreti; en düşük navlunun altına inmez; geçersiz aralık reddedilir | ✓ | `FreightPricingTests` (`Suggest_*`) |
| TC-77 | UC-09, FR-17, FR-16 | Durum: eşleşme öncesi iptal edilen ya da düzenlenen ilan, bekleyen talebi olan şoföre bildirilir | ✓ | `RevisedOrCancelledListing_NotifiesRequestingDrivers`, `RevisedListing_NotifiesRequestingDrivers` |

## 3. Uygulanan teknikler

**Kara kutu**
- **Sınır değer:** Her süre ve tutar kuralında sınırın iki yanı test edildi. Örnekler:
  - 50 km yarıçap: 49,999 listelenir, 50,1 listelenmez.
  - 7 gün puanlama, 48 saat itiraz yanıtı, 2 saat teklif, 30 gün yazışma.
  - Kısmi ödeme 0 / şoför payı.
  - Metin sınırları: 300 / 400 / 1000 / 2000 karakter.
- **Denklik sınıfı:** ADR'li ve ADR'siz şoför; IBAN, "elden" ve sıradan mesaj; dorse–yük uyumu.
- **Durum geçişi:** `Job` durumları bir tabloyla tanımlı. Her geçersiz geçiş için hata ve durumun değişmediği test
  edildi.

**Beyaz kutu**
- **McCabe:** Fonksiyon başına ≤ 10 her PR'da denetleniyor. Modül tablosu ve temel yol örneği:
  [mccabe-raporu.md](mccabe-raporu.md).
- **Kapsam:** Domain ve Application satır kapsamı ≥ %70 (K7, coverlet).
- **Mimari testleri:** Katman bağımlılıkları (Domain → hiçbir şey; Application → Domain).

**Güvenlik**
- Başkasının kaydı her uçta 404 döner (R2); var olup olmadığı bile söylenmez.
- Rol kısıtı: şoför yönetici uçlarında 403 alır.
- Eşleşmeden önce telefon gösterilmez (TC-10).
- Dosya türü ve boyutu (R8) denetleniyor.
- Bağımlılık açıkları K8 kapısında yakalanıyor.

**Performans (TC-11, NFR-01)**

| Koşul | Değer |
| --- | --- |
| Veri | 10.000 yayındaki ilan (Türkiye'ye yayılmış; ~%5'i Bursa çevresinde) |
| Yük | 50 eşzamanlı sanal kullanıcı, 60 sn, ara vermeden |
| Arama | 25–200 km yarıçap, 7 gün, dört sıralama, rastgele başlangıç |
| Ortam | GitHub Actions `ubuntu-26.04`, Docker Compose (API + PostGIS + SeaweedFS), 21 Kasım 2026 ([çalışma](https://github.com/onursahin-1/nakliye/actions/runs/44940072251)) |
| Sonuç | 5.827 istek (≈ 97 istek/sn) · hata %0 · medyan 483 ms · p90 714 ms · **p95 781 ms** · p99 1,01 sn · en fazla 3,02 sn |
| Faz 5 tekrarı | 11 Aralık 2026, `main` (`79d292e`: SignalR, NFR-04 düzeltmesi, yeni tasarım dahil), aynı koşullar ([çalışma](https://github.com/onursahin-1/nakliye/actions/runs/48888893356)) |
| Sonuç (11 Aralık) | 6.664 istek (≈ 111 istek/sn) · hata %0 · medyan 398 ms · p90 749 ms · **p95 836 ms** · p99 1,04 sn · en fazla 2,91 sn · 3 eşiğin 3'ü geçti |

- **Değerlendirme:**
  - NFR-01 (p95 < 2 sn) karşılanıyor. 11 Aralık tekrarında (SignalR ve sonraki eklemelerden sonra) da karşılanıyor:
    p95 836 ms, hata %0.
  - Üç ölçümde p95 781 ms, 1,24 sn ve 836 ms çıktı. Ölçümler paylaşımlı CI makinelerinde yapıldığı için koşular
    arasında bu büyüklükte fark beklenebilir; eğilim çıkarmak için aynı makinede tekrarlı ölçüm gerekir.
  - Yarıçap sorgusu PostGIS GiST indeksini (`ST_DWithin`) kullanıyor.
  - En yavaş istekler (≈ 3 sn) testin ilk saniyelerinde, bağlantı havuzu ısınırken görüldü (21 Kasım ölçümü).
- **Sınırlar:**
  - Bu ölçüm paylaşımlı bir CI makinesinde yapıldı, üretim donanımında değil.
  - Şoför tercihleri boş olduğu için uygunluk karşılaştırması en hafif hâliyle çalıştı.

## 4. Bulunan ve düzeltilen hatalar

Bu çalışmada testlerin, kalite kapılarının ve incelemenin yakaladığı hatalar:

| # | Nerede | Hata | Nasıl yakalandı | Düzeltme |
| --- | --- | --- | --- | --- |
| H1 | Mobil, UC-04/05 | `is/[id]` ve `taleplerim` rota dosyaları repoda yoktu; "İşi aç" eşleşmeyen rotaya düşüyordu | Kod incelemesi (bağlanmamış ekran) | Rotalar + rota testi (PR #6) |
| H2 | Mobil, UC-04 | "İşi al" (`RequestFooter`) ve işverenin talep listesi hiçbir ekrana bağlı değildi; uygulamada eşleşme yapılamıyordu | Kod incelemesi; test pasif düğmeyi bekliyordu | Ekranlara bağlandı, testler güncellendi (PR #9) |
| H3 | Mobil bağımlılık | `node-forge` 1.4.0'da yeni yüksek seviyeli açıklar | K8 (audit-ci) | 1.4.3'e yükseltme, izin listesi daraltıldı (PR #6) |
| H4 | Panel, UC-14 | Karardan sonra sayfa eski veriyi gösteriyordu | Panel testi | Sunucu yanıtı önbelleğe yazılır (PR #7) |
| H5 | Mobil, UC-14 | İade kararından sonra üst bilgi "ödeme şoföre aktarıldı" diyordu | İnceleme + model testi | Karara göre metin (PR #7) |
| H6 | Entegrasyon testleri | Ham metinde `"+90"` araması etkisizdi; JSON `+` karakterini `+` yazar | TC-10 yazılırken | JSON'u çözen `Phones` yardımcısı (PR #14) |
| H7 | Backend | `FirstOrDefault` indekslenebilir listede (CA1826); testte boş olabilecek değer (CS8629); dizi sabiti argüman (CA1861) | Derleme kapısı (0 uyarı) | Düzeltildi (PR #11, #14) |
| H8 | Mobil ve panel | Üç fonksiyon McCabe 11'e çıktı (`footerKind`, `ChatScreen`, `DecisionFormCard` 10) | ESLint `complexity` kapısı / McCabe ölçümü | Tablo ve alt bileşenlere bölündü |
| H9 | Mobil test | Dönüş yükü testi yük altında zaman aşımına düşüyordu (yarış durumu) | Tam test koşusu | Veri beklenir (`findBy…`) |
| H10 | Mobil, NFR-05 | 64 dokunulabilir öğenin 18'i 44 px'in altındaydı (36–40 px çipler ve sekmeler, alanı tanımsız yıldızlar, hitSlop'u küçük bağlantılar) | Yeni statik denetim (TC-59) | 44 px'e çıkarıldı; denetim kalıcı test oldu |
| H11 | Backend, NFR-02 | HTTPS için vekil başlıklarına koşulsuz güvenilseydi istemci `X-Forwarded-For` ile IP taklit edip OTP sınırını (R7) aşabilirdi | Tasarım incelemesi (kod birleşmeden önce) | Vekil başlıkları yalnızca `Security:TrustForwardedHeaders` ile açılıyor |
| H12 | Backend, NFR-06 | `Program.cs` üst düzey kodu yeni koşullarla McCabe 11'e çıktı | CA1502 kapısı | Kurulum `TransportSecurity` sınıfına taşındı |
| H13 | Backend, NFR-02 | `Cross-Origin-Resource-Policy` başlığı `same-site` idi (ZAP 90004, düşük risk) | OWASP ZAP taraması (TC-63) | `same-origin`; entegrasyon testi başlığı denetliyor |
| H14 | Backend, NFR-04 | Ödeme kayıtlarında tekil kısıt yoktu: aynı anda iki teslim onayı (çift dokunma ya da 48 saat otomatik onayıyla çakışma) şoföre iki ödeme yazabilirdi | Kod incelemesi (süre servisi tasarlanırken) | (iş, ödeme türü) tekil indeks; ödeme servisi idempotent; eşzamanlılık testi (TC-67) |
| H15 | Backend, UC-08 | Askıya alınan ya da silinen işverenin açık ilanları pazarda görünmeye ve talep almaya devam ediyordu; hesap silinince ilanı iptal edilse de bekleyen talepler açık kalıyordu | Use case karşılaştırması (UC-08 ↔ UC-03) | Pazar sorgusu ve talep yalnızca aktif işverenin ilanında; silmede bekleyen talepler kapanıyor; birim ve entegrasyon testi |
| H16 | Backend, UC-12 | İstemciden gelen saat (gecikmede tahmini varış, çevrimdışı adım zamanı) Türkiye ofsetiyle (+03:00) gelirse veritabanına yazılamıyor, 500 dönüyordu; mobil UTC gönderdiği için görünmüyordu | Entegrasyon testi (TC-69 yazılırken CI'da 500) | Alan modelinde UTC'ye çevriliyor; gecikme entegrasyon testi artık +03:00 gönderiyor; birim testi |
| H17 | Mobil, yapılandırma | Web derlemesi (`npm run web`, `expo export --platform web`) açılmıyordu: `react-native-web` bağımlılıklarda yoktu | Web üzerinde uçtan uca test kurulurken | Paket eklendi (Expo SDK 58 uyumlu ~0.21.4); TC-50 her PR'da web derlemesiyle koşuyor |
| H18 | Mobil, web | Web'de üç kırık: (1) bildirim kancası web'de olmayan API'yi çağırıp uygulamayı açılışta çökertiyordu; (2) "Dosya seç" Alert menüsü açıyordu, web'de Alert boş olduğu için hiçbir şey olmuyordu; (3) seçilen dosya expo-file-system `File` ile ekleniyordu, web'deki `blob:` adresini okuyamıyordu | TC-50 web derlemesinde | Bildirim yalnızca telefonda bağlanıyor; web'de dosya penceresi doğrudan açılıyor; içerik seçilirken okunup Blob olarak ekleniyor; birim testi |
| H19 | Backend, UC-08 | Yönetici aramasında Türkçe harf: Postgres ILIKE "I"yı "i"ye çevirir, "ı"ya değil; "ışık" yazan "Işık"ı, "sahin" yazan "Şahin"i bulamıyordu | Kod incelemesi (Türkçe harf işlemleri taraması) | Ad ve unvan `translate()` ile, aranan metin aynı tabloyla katlanıyor (ı/İ/I→i, ş→s, ğ→g, ü→u, ö→o, ç→c); entegrasyon testi |
| H20 | Geliştirme ortamı | `docker compose up`: PostGIS imajı ilk açılışta sunucuyu yerel sokette geçici başlatıp yeniden başlatıyor; soket denetimi o arada "hazır" deyip API'yi kapanan sunucuya bağlatıyor, API çöküp kalıyordu | TC-50 CI'da sunucu açılmadı | Sağlık denetimi TCP üzerinden; API `restart: on-failure` |
| H21 | Mobil, dil | Kesme işaretinden sonraki ekler sabitti: "Sincan'e 50 km içinde", "14:30'den sonra", "2027'e kadar"; eski test hatalı biçimi bekliyordu | TC-50 ekran dökümünde | `ui/turkishSuffix.ts`: ünlü uyumu, kaynaştırma ve sayıların okunuşuna göre ek (Sincan'a, 14:30'dan, 14:00'ten, 2027'ye); 24 durumlu birim testi |
| H22 | Mobil, UC-04 | Talep gönderildikten hemen sonra işveren onaylarsa "Taleplerim" 30 sn'lik önbellekten eski hâliyle açılıyor; onaylı talebe dokunan şoför işi değil, "artık yayında değil" diyen ilanı görüyordu | TC-50 | Liste her açılışta yeniden soruluyor; uygulamanın gerçek önbellek ayarlarıyla birim testi (düzeltme olmadan kırıldığı doğrulandı) |
| H23 | Mobil, UC-04, UC-10 | İşveren "Evet, bu şoförle eşleş"e bastıktan sonra iş ekranı zamanlamaya bağlı olarak açılmıyor, ilan sayfasında kalıyordu: ilan "eşleşti" olunca talep listesi ekrandan kalkıyor, TanStack Query o zaman `mutate`'in `onSuccess`'ini çağırmıyor. Şoförün teklif kabulünde de aynı kalıp | TC-50 işveren senaryosu (bir koşuda 4 dk ilan sayfasında kaldı) | Yönlendirme `mutateAsync` sonucuna bağlı; işveren senaryosu art arda geçiyor |
| H24 | Mobil, UC-12 4a | Bağlantı yokken "Yola çıktım" sonsuza dek yükleniyordu: TanStack Query, uygulama çevrimdışı olduğunu bilince işlemi duraklatıyor, çevrimdışı kuyruk hiç devreye girmiyordu (web'de; telefonda ağ durumu dinlenmeye başlansa orada da) | TC-50 iki telefon senaryosu | Teslimat adımları ve genel olarak işlemler bağlantıdan bağımsız çalışır (`networkMode: 'always'`); birim testi düzeltme olmadan kırılıyor |
| H25 | Mobil, UC-12 4a | Çevrimdışı kaydedilen adımlar **hiç gönderilmiyordu**: gönderim kilidi, uygulama açılışındaki boş kuyruk gönderiminden sonra kapalı kalıyordu (async gövdenin `finally`'si atamadan önce çalışıyor, kilit bitmiş bir sözle kapanıyordu). Birim testleri ilk gönderimi hep dolu kuyrukla yaptığı için görmemişti | TC-50 iki telefon senaryosu | Kilit atamadan sonra `.finally` ile açılıyor; açılıştaki boş gönderimi taklit eden birim testi |
| H26 | Yönetici paneli, UC-08, UC-14 | Kullanıcı reddedilen belgeyi düzeltip yeniden gönderdikten sonraki 30 sn içinde yönetici başvuruyu açarsa "inceleme beklemiyor" diyen eski hâli görüyordu (kuyrukta bekliyordu); itiraz ekranında da karşı tarafın yanıtı aynı şekilde görünmeyebilirdi | TC-50 panel senaryosu | Karar ekranları (başvuru, itiraz, itiraz yazışması) her açılışta sunucudan okunur; Vitest testi düzeltme olmadan kırılıyor |
| H27 | Yönetici paneli, UC-14 | İtiraz ekranının durum geçmişinde adımın adı yazmıyordu (yalnız kim ve ne zaman); yönetici hangi kanıt fotoğrafının yükleme, hangisinin teslim fotoğrafı olduğunu ayırt edemiyordu. "Fotoğrafı göster" bağlantısı da saate yapışık duruyordu | Kod incelemesi (Faz 3 sunumu için ekran görüntüsü alınırken) | Her adımın adı yazılır (Yüklendi, Teslim edildi, İtiraz açıldı…); düğme "Yükleme/Teslim fotoğrafını göster" diye adlandırılır; Vitest testi düzeltme olmadan kırılıyor |
| H28 | Backend + mobil, UC-10 | Şoför teklifi kabul ettiğinde sunucu işi oluşturup yanıt bağlantı koptuğu için telefona ulaşmazsa, şoför yeniden basınca "Bu ilan artık eşleşmeye açık değil" (409) alıyordu; iş aslında onundu | Kod incelemesi (ders forumundaki "bağlantı koparsa ne olur?" sorusu, 7 Aralık) | Aynı şoförün kabul ettiği teklife ikinci kabul aynı işi döndürür, para hareket ettirmez; birim + entegrasyon + mobil test (TC-74) |

## 5. Yapılmayanlar ve riskler

- **TC-49 / NFR-05:** Gerçek kullanıcıyla gözlem yapılmadı. Protokol ve sonuç tablosu hazır; 5 katılımcıyla
  uygulanmalı.
- **TC-50:** Elle protokolün adımlarının çoğu otomatik (7 senaryo). Telefonda denenmesi gerekenler: gerçek kamera, anlık bildirim (Expo proje kimliği gerekli), telefonda uçak modu ve iOS/Android farkları (NFR-07): [`uctan-uca-testi.md`](uctan-uca-testi.md).
- **UC-12 4a (çevrimdışı durum kuyruğu):** Kuyruk cihazın güvenli deposunda, fotoğraflar uygulama klasöründe tutuluyor.
  24 saatten eski adım sunucuda reddediliyor. Uygulamanın arka planda kapatılması birim testinde depoyu silip yeniden
  yükleyerek taklit ediliyor (TC-73); uçak modu ve gerçek kapatma telefonda elle denenmedi (TC-50 ile birlikte).
  Web derlemesinde güvenli depo olmadığı için kuyruk sayfa yenilenince kaybolur.
- **Anlık bildirimin telefonda denenmesi (FR-16):** Sunucu, kuyruk ve uygulama tarafı testli. Gerçek telefona
  gönderim için EAS proje kimliği (`app.json` → `extra.eas.projectId`) ve geliştirme derlemesi gerekiyor; Expo Go
  bunu desteklemiyor. O zamana kadar bildirimler uygulama içindeki kutuda görünüyor.
- **Kapsam ölçümünde geçici hata:** Bir CI koşusunda testlerin hepsi geçtiği hâlde coverlet kapsamı %0 ölçtü ve K7
  kapısı düştü; aynı commit yeniden çalıştırılınca %91,8 ölçüldü. Kod değil, ölçüm aracı kaynaklı. Tekrarlarsa
  `coverlet.msbuild` yerine `coverlet.collector` (VSTest veri toplayıcısı) denenmeli.
- **Elle sızma testi:** Yapılmadı. Otomatik OWASP ZAP API taraması her backend PR'ında çalışıyor (TC-63); sınırları
  [guvenlik-taramasi.md](guvenlik-taramasi.md) içinde.
