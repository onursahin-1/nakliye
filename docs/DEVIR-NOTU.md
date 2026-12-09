# Devir notu — Faz 4 sonu (24 Kasım 2026)

Bu not, Berat Kaan TUNALI'nın (backend ve veritabanı) Faz 4 boyunca yaptığı işleri ve projeyi devralacak kişinin
nereden devam edebileceğini özetler. Çalışma Claude (Anthropic, Claude Opus 5.5) ile yapıldı. Her parçanın yapay zekâ
kullanım beyanı (DIR) [`docs/dir/`](dir/) altındadır.

**Kısaca:** On beş use case'in hepsi kodda ve testli. Kalite kapıları her PR'da otomatik çalışıyor. Bulunan 26 hata
(H1–H26) düzeltildi. Kalan işler büyük ölçüde insan gerektiren testler (kullanılabilirlik, gerçek telefon) ve Faz 1
planında söz verilip uygulanmayan üç madde.

## 1. Şu anki durum

| | |
| --- | --- |
| `main` | `2bc96c5` (#21). Önceki birleşme: #16 (#17–#20 dahil) |
| Use case'ler | UC-01 – UC-15, ana ve alternatif akışlarıyla |
| Birim / mimari / entegrasyon | 395 / 4 / 99 test (entegrasyon gerçek PostGIS ve dosya deposuyla) |
| Mobil / yönetici paneli | 309 / 73 test |
| Uçtan uca (TC-50) | 7 senaryo, Playwright, gerçek sunucu; ≈ 7 dk |
| Kod kapsamı (backend) | Satır %91,8 · dal %85,3 (hedef ≥ %70) |
| McCabe | Her yerde ≤ 10 (derleme ve lint kırar) |
| Güvenlik / yük | OWASP ZAP (oturumlu, aktif tarama) ve k6 (50 kullanıcı, 10.000 ilan) geçiyor |
| API uçları | 76 ucun hepsi en az bir entegrasyon testinde çağrılıyor (CI kapısı) |

Ayrıntılı sonuçlar, izlenebilirlik ve hata kayıtları: [`docs/kalite/test-raporu.md`](kalite/test-raporu.md).

## 2. Neler yapıldı

| Alan | Ne geldi | PR |
| --- | --- | --- |
| Use case akışları | UC-04 – UC-15 eksik ve alternatif akışları: teklif (UC-10), ilan düzenleme/iptal (UC-09), mesajlaşma (UC-13), itiraz (UC-14), profil (UC-15), puanlama (UC-06), varış ve gecikme bildirimi (UC-12), makbuz | #6–#13, #19 |
| FR-16 bildirimler | Uygulama içi bildirim kutusu + telefona anlık bildirim (outbox tablosu, arka plan gönderici, Expo) | #15 |
| FR-06 mesafe | OSRM karayolu mesafesi; ulaşılamazsa kuş uçuşu × 1,25 | #17 |
| Süreler | Talep/teklif süresi dolumu, 48 saatlik otomatik teslim onayı (arka plan servisi) | #19 |
| UC-11 1a/2a | Teslim noktasından çıkan yeni ilan, o işin şoförüne "dönüş yükü" bildirimi olur | #20 |
| UC-12 4a | Bağlantı yokken şoför adımları cihazda kuyruğa girer, bağlantı gelince dokunulan saatle gönderilir; süreler sunucunun aldığı andan sayılır | #20, #21 |
| Güvenlik (NFR-02/03) | Bütün uçların yetki denetimi testle korunuyor; güvenlik başlıkları, HTTPS/HSTS, ileri yönlendirme başlıklarına güven ayarı, OWASP ZAP | #17, #18, #20 |
| Ödeme bütünlüğü (NFR-04) | Aynı iş için ikinci ödeme kaydı veritabanında engelli; eşzamanlı iki onay testi | #19 |
| Yönetici paneli | Yorum moderasyonu, karar ekranlarının her açılışta güncel veriyle açılması | #18, #21 |
| Uçtan uca test | Mobilin ve panelin web derlemesi + Docker Compose; 7 senaryo, iki telefon ve panel aynı testte | #20, #21 |
| CI kapıları | Kapsam özeti günlükte, uç kapsamı kapısı, uçtan uca iş akışı, kararlılık düzeltmeleri | #20, #21 |
| Belgeler | Test raporu (TC-01–TC-71, H1–H26), McCabe raporu, güvenlik taraması, kullanılabilirlik protokolü, elle uçtan uca protokol, DIR kayıtları | hepsi |

### Önemli tasarım kararları (kodu okurken bilinmesi gerekenler)

- **Bildirimler outbox ile gider:** Bildirim, işi değiştiren kayıtla aynı veritabanı işleminde yazılır;
  `PushDispatchWorker` sonra gönderir. İş geri alınırsa bildirim de gitmez. Bir saatten eski gönderilmemiş bildirim
  telefona gitmez, yalnızca kutuda kalır.
- **Süreler arka planda:** `DeadlineWorker` dakikada bir süresi dolan talepleri kapatır, 48 saati dolan teslimleri
  onaylar. Testlerde kapalıdır (`Deadlines:SweepInBackground=false`), testler süpürmeyi elle çağırır.
- **Çevrimdışı adım:** Sunucu, olay zamanını `?occurredAt=` ile geçmişe yazar. Bu zaman en fazla 24 saat eski olabilir
  ve son kayıttan önceye gidemez; 5 dakikalık saat kayması "şimdi" sayılır. 48 saatlik onay gibi süreler yine
  sunucunun adımı aldığı andan sayılır. Mobilde kuyruk `features/matching/offlineQueue.ts` içindedir.
- **Saatler UTC saklanır:** İstemci +03:00 gönderebilir; alan modeli UTC'ye çevirir (H16). Yeni bir tarih alanı
  eklerken `ToUniversalTime()` unutulmamalı; Npgsql başka ofseti yazamaz.
- **Türkçe:** Yönetici aramasında ı/İ/I, ş, ğ, ü, ö, ç katlanır (`Infrastructure/Persistence/SqlText.cs`).
  Kesme işaretinden sonraki ekler ünlü uyumuna ve sayının okunuşuna göre üretilir (`mobile/src/ui/turkishSuffix.ts`).
  Yeni metinde `'e`, `'den` gibi sabit ek yazılmamalı.
- **TanStack Query tuzakları (H22–H26):** İşlemden sonra yönlendirme `mutateAsync` sonucuna bağlanmalı (bileşen
  ekrandan kalkarsa `mutate`'in `onSuccess`'i çalışmaz). Karar verilen ekranlar `refetchOnMount: 'always'` ile açılır.
  İşlemler `networkMode: 'always'` ile çalışır, çevrimdışıyken duraklatılmaz.
- **Migration'lar elle yazılıyor:** `Designer` dosyası model anlık görüntüsünün kopyasıdır. CI, bekleyen model
  değişikliği varsa kırılır.

## 3. Devralan kişinin yapabilecekleri

### Ekipten biri yapmalı (kodla çözülemiyor)

1. **Açık eski PR'ları kapatın:** #6–#15'in (Kaan) ve #2–#4'ün (Onur) içeriği main'de. #5 gereksiz: node-forge açığı
   paket yükseltilerek kapatıldı.
2. **main için dal koruması (repo sahibi):** Settings → Branches → `main`. PR zorunlu olsun, CI ve "Uçtan uca test"
   yeşil olmadan birleşmesin. Faz 1 belgesi bunu söz veriyor; şu an teknik olarak zorlanmıyor.
3. **Kullanılabilirlik testi (TC-49, NFR-05 "3 dakikada iş bulma"):** 5 katılımcıyla
   [`kullanilabilirlik-testi.md`](kalite/kullanilabilirlik-testi.md) protokolü.
4. **Telefonda elle test (≈ 40 dk):** Web'de denenemeyenler: gerçek kamera, telefona anlık bildirim, telefonda uçak
   modu, iOS ve Android farkları (NFR-07). Protokol: [`uctan-uca-testi.md`](kalite/uctan-uca-testi.md); sonucu
   tablosuna yazın.
5. **Gerçek anlık bildirim:** Expo hesabında bir proje açıp kimliğini `mobile/app.json` → `extra.eas.projectId`
   alanına yazın, bir geliştirme derlemesi (development build) alın. Sunucuda `PUSH_PROVIDER=Expo` ve
   `EXPO_ACCESS_TOKEN` ayarlayın. Şu an sunucu bildirimleri yalnızca günlüğe yazıyor (`Log`).
6. **SonarCloud (Faz 1 planında var):** Kurulacaksa hesap ve `SONAR_TOKEN` gerekir; CI'a eklemek kısa iş. Kurulmayacaksa
   hocaya "aynı kapıları CI'da kendimiz ölçüyoruz" (McCabe, kapsam, uyarısız derleme, ZAP) diye karar kaydı yazın.

### Kodla devam edilebilecekler (önerilen sıra)

1. **Gerçek zamanlı güncelleme (Faz 1'de SignalR):** Şu an ekranlar 30 saniyede bir ve uygulama öne gelince
   yenileniyor; mesajlar da öyle. Ya SignalR hub'ı (mesajlar, iş durumu, bildirim sayısı) eklenmeli ya da bu
   değişiklik DIR'e karar olarak yazılmalı. *(9 Aralık 2026: SignalR kanalı eklendi, bkz. [DIR](dir/2026-12-09-signalr-anlik-olaylar.md).)*
2. **FR izlenebilirliği:** Test raporu use case bazında tam; ama FR-09, 10, 12, 13, 15, 17, 18, 19 numarasıyla
   geçmiyor. Faz 1'deki FR listesiyle rapora "FR → UC → test" sütunu eklenmeli.
3. **Uçtan uca testte kalmayanlar:** Yük tercihleri ekranı (şu an API ile ayarlanıyor), dönüş yükü listesi ekranı,
   profil ve değerlendirmeler ekranı (UC-15), bildirim kutusu ekranı, panelde hesap askıya alma ve yorum moderasyonu.
   Yardımcılar hazır: `e2e/tests/api.ts`, `e2e/tests/ui.ts`.
4. **Telefonda otomatik test:** Playwright web derlemesini sürüyor. Maestro + Android emülatörü ile asıl uygulama da
   CI'da sürülebilir (GitHub Actions'ta KVM'li emülatör; derleme ≈ 20 dk).
5. **Web'de çevrimdışı kuyruk kalıcı değil:** Kuyruk telefonda güvenli depoda tutuluyor; web'de güvenli depo
   olmadığı için sayfa kapanırsa kaybolur. Web sürümü kullanıcıya açılacaksa `localStorage` yedeği eklenmeli.
6. **Bağımlılık izin listesi:** `mobile/audit-ci.jsonc` içinde zod açığı (Expo komut satırı aracı üzerinden,
   uygulama paketine girmiyor) Expo güncellemesi bekliyor; her sprint başında kontrol edilmeli.
7. **Kapsam ölçümü:** Coverlet iki kez kapsamı %0 ölçtü; birim testleri ayrı adıma alınınca düzeldi. Tekrarlarsa
   `coverlet.msbuild` yerine `coverlet.collector` denenmeli.

### Bilinen sınırlar

| Konu | Durum |
| --- | --- |
| Ödeme | Sahte servis (`FakePaymentService`), idempotent. Gerçek sağlayıcı `IPaymentService` arayüzüyle bağlanır (NFR-08) |
| Mesafe | Docker Compose'da OSRM'nin herkese açık demo sunucusu (`router.project-osrm.org`) kullanılıyor; 3 sn'de yanıt gelmezse kuş uçuşu × 1,25. Ürün için kendi OSRM sunucunuz gerekir |
| SMS | Yok; geliştirme modunda kod API yanıtında ve günlükte (`Auth:ExposeOtpInResponse`) |
| Kod isteği sınırı | IP başına dakikada 10 (`Auth:OtpRequestsPerMinute`); uçtan uca testte 1000 yapılıyor |

## 4. Çalışma notları

- **24 Kasım'da `main`'in geçmişi yeniden yazıldı:** 21–23 Kasım commit'lerinde yazar e-postası yanlışlıkla
  `kaan@users.noreply.github.com` girilmişti; GitHub bunları başka bir kullanıcıya bağlıyordu. E-posta düzeltilip
  `main` zorla gönderildi; kod ve commit mesajları aynı, yalnızca commit kimlikleri değişti. Eski bir yerel kopyanız
  varsa bir kez `git fetch origin && git checkout main && git reset --hard origin/main` çalıştırın; eski dallarınızı
  `main`'in üstüne yeniden kurun.

- **Uçtan uca testi yerelde çalıştırmak:** [`e2e/README.md`](../e2e/README.md).
- **CI'da bir iş kırmızıysa:** Artefakt indirmeden günlükten okunur. Kapsam özeti testsiz satır numaralarını,
  uçtan uca test de düşen ekranın metnini ve hatalı istekleri yazdırır.
- **Commit biçimi ve dal kuralı:** [`CONTRIBUTING.md`](../CONTRIBUTING.md). Yapay zekâyla yapılan her iş için `docs/dir/`
  altına DIR kaydı ve [`docs/dir/README.md`](dir/README.md) tablosuna bir satır eklenir.
- **Prettier'ı depoda çalıştırmayın:** Projede yapılandırması yok; dosyaların tamamını çift tırnakla yeniden yazar.
  Biçim kuralları ESLint'te.
