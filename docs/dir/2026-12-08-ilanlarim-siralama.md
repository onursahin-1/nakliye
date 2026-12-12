# DIR kaydı: İlanlarım listesinde kapanan ilanların sona alınması

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `feature/UC-09-ilanlarim-siralama`

## Ne için kullanıldı?

PR 32'nin telefon denemesinde iptal edilen ilanın listenin en üstünde durduğu görüldü. Liste artık süren ilanları
(yayında, eşleşti) önce, iptal edilen ve süresi dolanları sonda gösteriyor; her grupta sunucunun sırası korunuyor.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/features/listings/ShipperListings.tsx` | `sortForList` |
| `mobile/src/features/listings/__tests__/ShipperListings.test.tsx` | Sıralama testi |

## Doğrulama

- Mobil: tip kontrolü ve lint temiz; `ShipperListings.test` 5/5 geçti.
- **İnceleyen:** Onur ŞAHİN (PR #34'ü 8 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 17)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 17 · İlanlarım ve TC-50** paketinin parçasıdır: TC-50 seçicileri (PR #27), İlanlarım bilet kartı (PR #32), iptal ve süresi dolan ilanların sona alınması (PR #34).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | İşverenin İlanlarım listesinin yeni kart tasarımına geçmesini ve iptal/süresi dolan ilanların listenin sonuna alınmasını Meryem istedi. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): yeni kartı ve sıralamayı ekranda gördükten sonra ekran görüntüleriyle düzeltme istedi; TC-50 uçtan uca testlerini kendisi çalıştırıp sonucunu kontrol etti. |
| Kontrol (R) | 4/5 | PR'lar başka üyelerce onaylandı (Ebubekir #27 ve #32, Onur #34). Ebubekir 12 Aralık'ta #27 ve #32'ye neyi kontrol ettiğini yazdı (seçiciler, erişilebilirlik etiketi, eklenen test, CI ve uçtan uca test). Meryem'in beyanına göre (12 Aralık) ekip uygulamayı 6 telefonda (5 iPhone, 1 Android) ve bilgisayarlarda her değişiklikten sonra elle denedi; kayıt tutulmadı (test raporu Bölüm 1.1 C). 5 değil: kontroller diff ve CI düzeyinde, yapılandırılmış bir cihaz testi kaydı yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
