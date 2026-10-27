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
- [Ebubekir'in incelemesi ve değiştirdiği noktalar buraya yazılacak.]
- Testler: backend 306 (kapsam %89), mobil 154, yönetici paneli 58.

## DIR alanları

[Dersteki DIR şablonunun alanlarını ve skorunu buraya ekleyin.]
