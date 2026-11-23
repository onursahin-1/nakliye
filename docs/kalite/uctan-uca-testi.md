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
| | | | | | |

Hatalı adımlar test raporundaki "Bulunan hatalar" tablosuna yeni H numarasıyla eklenir.
