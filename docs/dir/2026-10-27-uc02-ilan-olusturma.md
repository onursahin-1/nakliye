# DIR kaydı: UC-02 yük ilanı oluşturma

- **Tarih:** 27 Ekim 2026
- **Faz / sprint:** Sprint 2
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Onur ŞAHİN (use case sahibi Ebubekir ÇAVDAR; ekip kararıyla Onur yazdı, Ebubekir inceleyecek)

## Ne için kullanıldı?

- Ekran taslakları (tasarım tuvali, pano 17–22): işveren ana ekranı, Güzergah, haritada konum düzeltme, Yük, Navlun,
  Kontrol et ve yayınla; hata/uyarı hâlleri (3a, 4a, 6a, uzak iğne, onay bekleyen işveren).
- Ekibin verdiği kararlar (27 Ekim):
  - adres girişi: il/ilçe listesi + açık adres; isteyen haritada iğneyle ince ayar yapar (iğne ilçe merkezine en fazla 40 km)
  - mesafe: kuş uçuşu × 1,25 ("yaklaşık"); `IRouteDistance` arayüzünün arkasında, OSRM'ye tek sınıfla geçilebilir
  - önerilen fiyat: dorse tipine göre km başı ücret × mesafe, ±%15; ADR'li yükte %15 ek; en düşük navlun 3.000 TL
  - platform payı %3 (en fazla %10)
- İl/ilçe verisi: Vikipedi "Türkiye'nin ilçeleri" tablosundan 81 il, 973 ilçe, ilçe merkezi koordinatı ve coğrafi bölge
  (CC BY-SA 4.0; kaynak dosyanın içinde yazılı). Plaka kodları resmî sıraya göre yazıldı, ilçe sayısı 973 olarak doğrulandı.
- Backend: `GET /places`, `POST /listings/quote`, `POST /listings`, `GET /me/listings`; ilan kuralları (dorse–yük uyumu,
  mesafeye göre teslim süresi, il/ilçe/bölge), `FreightPricing`, `ListingService`, migration `ListingPlaces`.
- Mobil: işveren ana ekranı (yeni ilan düğmesi, ilanlarım), 4 adımlı ilan formu, il/ilçe arama listesi, harita
  (react-native-maps), gün ve saat seçimi, önerilen aralık çubuğu, platform payı ve şoföre geçecek tutar.
- Birim, entegrasyon ve bileşen testleri (TC-16); akış web'de gerçek API ile uçtan uca denendi.

## Revizyon: ilan formu v2 ve ilan detayı (27 Ekim, akşam)

Onur'un elle testinden gelen geri bildirim: form çok uzundu, saat seçimi açılır listeydi, ilan kartına dokunulamıyordu.

- Yeni taslaklar (tasarım tuvali, pano 23–29) ekipçe onaylandıktan sonra uygulandı.
- Form 5 adıma ayrıldı: Güzergah, Zaman, Yük, Navlun, Kontrol. Adım adları ilerleme çubuğunun altında yazar; ana düğme ekranın altında sabittir.
- İl ve ilçe tek arama kutusundan seçilir ("nil" → Nilüfer · Bursa); kutu boşken il listesinden ilçelere inilir.
- Yükleme ve teslim aralıkları iPhone alarmındaki gibi kaydırmalı çarkla seçilir (saat + 15 dakikalık adımlarla dakika);
  bitiş başlangıçtan önceyse "Tamam" pasif olur. Zaman adımında en erken varış ve iki günlük çizelge gösterilir.
- Yük adımında yalnızca yüke uygun dorseler listelenir; navlun adımında "Önerilen fiyatı kullan" düğmesi var
  (önerilen aralığın ortası, 10 TL'ye yuvarlanır).
- İlanlarım kartına dokununca ilan detayı açılır (`/ilan/[id]`): durum, güzergah ve zaman, yük, ücret dağılımı, talepler (şimdilik boş).
  Düzenleme ve iptal UC-09 ile gelecek.
- Hata düzeltmeleri: hesap değişince sorgu önbelleği temizlenir (şoför hesabından çıkıp işverene girince şoför menüsü
  görünüyordu); gövdesiz 404'te "sunucu güncel olmayabilir" mesajı çıkar.
- Sunucu tarafında değişiklik yok.

## Güvenlik ve doğruluk kararları

| Risk / konu | Uygulanan önlem | Test |
| --- | --- | --- |
| R2 Yetkisiz işlem | Yalnızca onaylı (aktif) işveren yayınlar; şoför 403 alır; ilan sahibi oturumdan alınır | `PendingShipper_CannotPublish`, `PendingShipper_AndDriver_CannotPublish` |
| R3 İstemciden değer değiştirme | Mesafe, önerilen aralık ve platform payı sunucuda hesaplanır; telefonun gönderdiği mesafe kullanılmaz | `ActiveShipper_PublishesListing_WithServerSideDistanceAndPlaces` |
| Saat dilimi | Saatler Türkiye saatiyle (+03:00) gönderilir, veritabanına UTC yazılır | `Publish_StoresTimesInUtc` |
| Konum hatası | İğne ilçe merkezine 40 km'den uzaksa reddedilir | `PinFarFromDistrict_IsRejected` |

## Ekibin katkısı ve doğrulaması

- Kararlar ve taslaklar ekip tarafından onaylandı.
- Km başı ücretler örnek değerlerdir; ürün sahibi (Batuhan KÖKSAL) güncel piyasa fiyatlarıyla `appsettings.json` → `Pricing` bölümünü güncellemeli.
- Onur'un elle testinden sonra form yeniden yaptırıldı (yukarıdaki "Revizyon: ilan formu v2" bölümü): 5 adım, tek arama
  kutusu, kaydırmalı saat çarkı, ilan detayı ve iki hata düzeltmesi.
- Ebubekir'in incelemesi 13 Aralık 2026'da eklendi (aşağıda "İnceleyen"); PR #3 onaysız birleşmişti (8 Aralık 2026).
- Testler: backend 306 (kapsam %89), mobil 171 (kapsam %95,6), yönetici paneli 58.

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

- **İnceleyen:** Ebubekir ÇAVDAR (use case sahibi), 13 Aralık 2026, Claude yardımıyla. PR #3'teki ilan oluşturma kodunu use case adımlarıyla karşılaştırdım. Yalnızca onaylı işverenin ilan yayınlayabildiğini, mesafe, önerilen fiyat aralığı ve platform payının sunucuda hesaplandığını, saatlerin UTC olarak kaydedildiğini ve ilçe merkezine 40 km'den uzak iğnenin reddedildiğini kontrol ettim; her birinin testi var. Km başı ücretler UC-02'deki örnek değerlerle duruyor, güncellenmesi gerekiyor.
