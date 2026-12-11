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
