# DIR kaydı: İzlenebilirlik tablosunda eksik eşlemeler (FR-06, FR-11, FR-17)

- **Tarih:** 12 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, Claude Code ajan modunda
- **Kullanan:** Batuhan KÖKSAL
- **Dal:** `docs/izlenebilirlik-eksik-eslemeler`

## Ne için kullanıldı?

Meryem CAN, ürün sahibi olarak `docs/kalite/izlenebilirlik.md` tablosundan 5–10 satırın FR → UC → test eşlemesinin
kontrol edilmesini istedi (PR #30). Claude, test raporunda gereksinim ID'siyle doğrudan bir teste bağlanan 8 FR
satırını (FR-06, FR-07, FR-08, FR-11, FR-14, FR-17, FR-19, FR-20) seçti ve her satırda bağlı testin gerçekte neyi
denetlediğini koddan okudu. Batuhan bulguların özetini okudu ve düzeltilmesine karar verdi; satırları tek tek koddan
kendisi açıp bakmadı.

| Satır | Bulgu |
| --- | --- |
| FR-07, FR-08, FR-14, FR-19, FR-20 | Bağlı test gereksinimin söylediğini denetliyor |
| FR-11 | Doğrudan bağlı tek test TC-01 (komisyon oranı sınırı). Emanetteki ödemenin teslim onayında serbest kalması `DeliveryServiceTests`'te (TC-29 – 35) test ediliyor ama FR-11'e bağlı değildi |
| FR-06 | TC-58 yalnızca mesafeyi denetliyor. Önerilen fiyatın testleri (`FreightPricingTests`, `Suggest_*`) hiçbir TC'ye bağlı değildi |
| FR-17 | İptal bildirimi test ediliyordu ama TC'ye bağlı değildi. Düzenleme bildirimi (`ListingRevised`) kodda vardı, testi yoktu |

## Yapılanlar

| Dosya | Değişiklik |
| --- | --- |
| `docs/kalite/test-raporu.md` | TC-29 – 35'e FR-11 ve ödeme kuralı eklendi; TC-01'in tanımı "platform komisyon oranı" olarak netleştirildi; yeni TC-76 (önerilen fiyat, FR-06) ve TC-77 (ilan değişikliği bildirimi, FR-17) |
| `backend/tests/Nakliye.UnitTests/Application/NotificationTests.cs` | `RevisedListing_NotifiesRequestingDrivers`: ilan düzenlenince bekleyen talebi olan şoföre "ilan değişti" bildirimi gider |
| `docs/kalite/izlenebilirlik.md` | `tools/metrics/izlenebilirlik.py` ile yeniden üretildi |

Uygulama kodu değişmedi.

## Doğrulama

- Backend birim testleri yerelde çalıştırıldı: 404/404 geçti (yeni test dahil), kapsam eşiği (K7) geçti.
- Tablo üreticisinin çıktısında fark yalnızca FR-05, FR-06, FR-11, FR-16, FR-17 satırlarında.
- 8 satırın kontrolünü Claude yaptı; bağımsız inceleme PR'da bekleniyor.

## DIR puanı (öz değerlendirme önerisi)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| D | 3 | Görev ürün sahibinden net geldi (5–10 satır, sonuç PR #30'a); kapsamı ve satırları Claude seçti |
| I | 3 | Batuhan bulguların "yanlış eşleme" değil "eksik eşleme" olduğunu anlayıp yalnızca belgeyle yetinmeyip eksik testin yazılmasına karar verdi; satır seçimi ve kontrol Claude'daydı |
| R | 3 | Testler yerelde koştu, tablo betikle üretildi; satırları Batuhan bağımsız tekrar etmedi, inceleme bekliyor |

**Floor(0,8 × 3 × 3 × 3) = 21 · Bant 2.** İnceleyen kontrol ettiğini yazarsa R 4'e çıkabilir (DIR 28).

- **İnceleyen:** [ ]
