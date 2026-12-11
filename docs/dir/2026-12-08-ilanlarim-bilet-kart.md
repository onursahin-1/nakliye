# DIR kaydı: işverenin "İlanlarım" listesinin bilet kartına geçirilmesi

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `feature/UC-09-ilanlarim-yeni-tasarim`

## Ne için kullanıldı?

Ebubekir'in 6 Aralık tasarımında şoförün talepleri ve yük pazarı `TicketCard` bilet kartına geçmişti; işverenin ana
ekranındaki "İlanlarım" listesi eski kartta kalmıştı (devir notunda açık madde). Liste aynı bilet kartına geçirildi.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/features/listings/ShipperListings.tsx` | `ListingCard` artık `TicketCard`: şehir kodları, ilçe, mesafe, yük satırı, koçanda navlun, üstte durum |
| `mobile/src/features/listings/__tests__/ShipperListings.test.tsx` | Yeni kart için beklentiler; eşleşen ve iptal edilen ilan testi eklendi |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Eşleşen ilan | Koyu bilet | Şoför tarafında süren iş koyu; aynı anlam |
| İptal ve süresi dolan ilan | Soluk bilet | Şoför tarafında geçmiş talepler soluk |
| Erişilebilirlik etiketi | Değişmedi ("Bursa → Ankara ilanını aç") | TC-50 uçtan uca testleri bu etiketle ilanı açıyor |

## Doğrulama

- Mobil (yerelde, Node 22): tip kontrolü ve lint temiz; Jest 50 paket, 321 test geçti.
- Ekran gerçek cihazda ya da tarayıcıda görsel olarak denenmedi.
- **İnceleyen:** Ebubekir ÇAVDAR (PR #32'yi 8 Aralık 2026'da GitHub'da onayladı)
