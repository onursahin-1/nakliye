# Uçtan uca test protokolü (TC-50)

Telefonda, gerçek sunucuyla, tek bir yük ilanının kayıttan puana kadar bütün yolculuğu. Otomatik testler her parçayı
ayrı ayrı deniyor (birim, entegrasyon, bileşen); bu protokol parçaların telefonda birlikte çalıştığını gösterir.
Yaklaşık 40 dakika sürer. Bir kişi yürütür, sonucu en alttaki tabloya yazar.

Bu protokolün A–E adımlarının ve itiraz bölümünün tamamı her PR'da otomatik olarak da koşar (`e2e/`, 7 senaryo,
Playwright; mobilin ve yönetici panelinin web derlemesi + gerçek sunucu; bağlantısızlık tarayıcıyla taklit edilir).
Bu protokolün asıl amacı web'de denenemeyenler: **gerçek kamera, telefona anlık bildirim, telefonda uçak modu ve
iOS/Android farkları (NFR-07).**

## Hazırlık

| Gerekli | Nasıl |
| --- | --- |
| Sunucu | Depo kökünde `docker compose up -d --build`; `http://localhost:8080/health/ready` "Healthy" demeli |
| Yönetici paneli | `admin` klasöründe `npm install && npm run dev` → `http://localhost:5173`, telefon `+90 555 000 00 00` |
| İki telefon | Biri **işveren**, biri **şoför**; ikisinde de Expo Go. Tek telefon varsa işveren adımlarını önce yapıp çıkış yapın |
| Uygulama | `mobile/.env` içinde `EXPO_PUBLIC_API_URL=http://<bilgisayarın yerel IP'si>:8080`; `npx expo start`, QR kodu okutun |
| Dosyalar | Telefonda ehliyet ön/arka, SRC ve vergi levhası yerine kullanılacak herhangi 3–4 fotoğraf |

SMS gönderilmez: doğrulama kodu geliştirme modunda kod ekranında "Geliştirme kodu: …" olarak görünür, ayrıca
`docker compose logs api | grep "doğrulama kodu"` ile okunur.

## Adımlar

Her adımda **Beklenen** sütununu kontrol edin; uymayan adımı "Sonuç" tablosuna not edip devam edin.

### A. İşveren kaydı ve onayı (UC-07, UC-08)

| # | Kim | Yapılacak | Beklenen |
| --- | --- | --- | --- |
| A1 | İşveren | Telefon numarasını girin → **Kodu gönder** → kodu girin → **Doğrula** → rol: işveren | Başvuru ekranı açılır |
| A2 | İşveren | **Yetkili kişi**, **Firma unvanı**, **Vergi kimlik numarası** (geçerli bir VKN) → vergi levhası fotoğrafı → **Onaya gönder** | "İnceleniyor" durumu; geçersiz VKN'de hata mesajı |
| A3 | Yönetici | Panelde başvuruyu açın, belgeyi görün, onaylayın | Başvuru listeden düşer |
| A4 | İşveren | Uygulamayı yenileyin | Ana sayfa ve **Yeni ilan oluştur** görünür; bildirimlerde onay bildirimi |

### B. Şoför kaydı, onayı ve tercihleri (UC-07, UC-08, FR-05)

| # | Kim | Yapılacak | Beklenen |
| --- | --- | --- | --- |
| B1 | Şoför | Kayıt, rol: şoför → **Ad soyad** → ehliyet ön/arka + SRC → **Onaya gönder** | Eksik belge varsa düğme ne eksik olduğunu söyler |
| B2 | Yönetici | Şoför başvurusunu onaylayın | — |
| B3 | Şoför | **Yük tercihlerim**: **Plaka**, **Dorse** tenteli, **Kapasite (t)** 26, yük türü kuru gıda, bölge Ankara ve Bursa → **Tercihleri kaydet** | Kaydedildi; ana sayfada **Yük pazarına git** |

### C. İlan, talep ve eşleşme (UC-02, UC-03, UC-04, FR-16)

| # | Kim | Yapılacak | Beklenen |
| --- | --- | --- | --- |
| C1 | İşveren | **Yeni ilan oluştur**: yükleme Bursa Nilüfer (yarın), teslim Ankara Sincan (ertesi gün), kuru gıda 18 t 33 palet, tenteli, navlun 18.500 TL → **İlanı yayınla** | "Yayınlandı · ≈ … km"; **Şoföre geçecek** tutarı platform payı düşülmüş |
| C2 | Şoför | Bildirimler | "Uygun yük" bildirimi; dokununca ilan açılır |
| C3 | Şoför | Yük pazarında ilanı bulun → **İşi al** → **Evet, işi alıyorum** | **Taleplerim**'de "bekliyor"; işverenin telefon numarası görünmez |
| C4 | İşveren | İlanın talepleri → **Onayla** | İş açılır; iki taraf birbirinin telefonunu görür; şoföre "Talebin onaylandı" bildirimi |

### D. Teslimat ve bağlantısız adım (UC-05, UC-12, UC-12 4a, UC-13)

| # | Kim | Yapılacak | Beklenen |
| --- | --- | --- | --- |
| D1 | Şoför | İşi açın → **Mesajlar**: "Yarın 08:00'de rampadayım." | İşverende mesaj ve bildirim; okununca "okundu" |
| D2 | Şoför | **Yükleme noktasındayım** | İşverene "şoför yükleme noktasında" bildirimi |
| D3 | Şoför | **Yükleme bitti, fotoğraf ekle** → **Fotoğraf çek** | Durum "yüklendi"; işveren fotoğrafı görür |
| D4 | Şoför | **Uçak modunu açın** → **Yola çıktım** | Hata **çıkmaz**: "Bağlantı yok. Cihazda bekleyen adımlar: Yola çıktım (saat)…"; sıradaki adım (teslim fotoğrafı) görünür |
| D5 | Şoför | 2–3 dakika bekleyin, **uçak modunu kapatın**, uygulamayı öne alın | En geç 30 sn içinde not kaybolur; işverende iş geçmişinde "Yola çıktım" **uçak modundaki saatle** ve "Çevrimdışı kaydedildi" notuyla |
| D6 | Şoför | **Gecikme bildir**: yeni tahmini varış + neden → **Gecikmeyi bildir** | İşverende bildirim ve iş ekranında yeni tahmini varış |
| D7 | Şoför | Teslim fotoğrafı ekleyin | Durum "teslim edildi"; işverende **Teslimi onayla** ve **Sorun var, itiraz et** |

### E. Onay, ödeme ve puan (UC-05, UC-06)

| # | Kim | Yapılacak | Beklenen |
| --- | --- | --- | --- |
| E1 | İşveren | **Teslimi onayla** | İş "tamamlandı"; şoföre ödeme bildirimi; makbuz kartında **Makbuz no**, **Şoföre aktarılan** |
| E2 | İki taraf | Puanlama kartında yıldızlar + **Yorum (isteğe bağlı)** → **Gönder** | Kart kapanır; ikinci kez puanlanamaz |
| E3 | Herkes | Karşı tarafın profilini açın | Ortalama puan ve yorum görünür; telefon numarası görünmez |

### İsteğe bağlı: itiraz (UC-14)

C ve D'yi yeni bir ilanla tekrarlayın; E1'de **Sorun var, itiraz et** → neden ve açıklama → **İtirazı gönder**. Şoför
**Yanıtı gönder** ile yanıtlar; yönetici panelde yazışmayı ve fotoğrafları görüp karar verir. Beklenen: karara göre
**Şoföre aktarılan** / **İşverene iade** tutarları ve iki tarafa bildirim.

## Sonuç

| Tarih | Yürüten | Telefonlar (model, Android/iOS sürümü) | Geçen adımlar | Kalan / hatalı adımlar | Not |
| --- | --- | --- | --- | --- | --- |
| 16 Aralık 2026, 17.00 | Meryem CAN (okulda; sunucu ve panel kendi MacBook Pro'sunda, Docker, Chrome) | iPhone 13, iOS 27.2.1, Expo Go; işveren ve şoför rolleri sırayla | A–E: 21/21 · itiraz ve panel: 5/5 | 0 hatalı, 0 denenmedi | D5: uçak modu kapatılınca "Yola çıktım" işveren ekranına 1–2 sn'de, elle yenilemeden düştü; uçak modundaki işlem saati korundu (hedef ≤ 30 sn) |
| 16 Aralık 2026, 17.05 | Onur ŞAHİN (okulda; sunucu ve panel kendi Windows 11 bilgisayarında, Docker, Chrome) | iPhone 17 Pro, iOS 27.3, Expo Go; işveren ve şoför rolleri sırayla | A–E: 21/21 · itiraz ve panel: 5/5 | 0 hatalı, 0 denenmedi | D5 yaklaşık 1 sn; bağlantı sonrası mesajlar yaklaşık 1 sn'de geldi. C1/E1: 35.890 TL navlunda %3 platform payı 1.076,70 TL, şoföre 34.813,30 TL |
| 16 Aralık 2026, 16.30–16.59 (ön oturum) | Simülatör oturumu, OpenAI Codex ile yürütüldü | iPhone 18 Pro simülatörü (iOS 27.2) ve iPhone 17 simülatörü (iOS 26.5), Expo Go; panel Chrome | A–E: 6/21 arayüzden · itiraz ve panel: 2/5 | 0 hatalı; 15 + 3 adım yalnızca API üzerinden kontrol edildi | Gerçek kamera ve uçak modu simülatörde denenemedi. Onaydan sonra işveren ekranındaki başvuru durumu uygulama yeniden yüklenene kadar eski kaldı |

Telefon sonuçları, iki denemeyi yapan Meryem CAN ve Onur ŞAHİN'in ekip kaydına göre yazıldı (16 Aralık 2026; adım
adım notlar Meryem CAN'da). Android'de bu protokolle kayıtlı bir deneme yapılmadı; UC-04/UC-05 akışı 14 Aralık'ta
Samsung Galaxy A35'te ayrıca denendi ([DIR](../dir/2026-11-10-uc04-uc05-is-talebi-teslim.md)).

Hatalı adımlar test raporundaki "Bulunan hatalar" tablosuna yeni H numarasıyla eklenir.
