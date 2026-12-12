# DIR kaydı: İzlenebilirlik tablosunda eksik eşlemeler (FR-06, FR-11, FR-17)

- **Tarih:** 12 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, Claude Code ajan modunda
- **Kullanan:** Batuhan KÖKSAL
- **Dal:** `docs/izlenebilirlik-eksik-eslemeler`

## Ne için kullanıldı?

Meryem CAN, ürün sahibi olarak `docs/kalite/izlenebilirlik.md` tablosundan 5–10 satırın FR → UC → test eşlemesinin
kontrol edilmesini istedi (PR #30). Claude, test raporunda gereksinim ID'siyle doğrudan bir teste bağlanan 8 FR
satırını (FR-06, FR-07, FR-08, FR-11, FR-14, FR-17, FR-19, FR-20) seçti ve her satırda bağlı testin gerçekte neyi
denetlediğini koddan okudu. Batuhan 8 satırın testlerini kendisi de açtı; test adlarını ve `Assert` satırlarını
gereksinimle karşılaştırıp bulgulara katıldı. Kodun ayrıntısının tamamını izleyemediğini kendisi belirtti. Eksiklerin
yalnızca PR #30'a yazılmakla kalmayıp düzeltilmesini Batuhan önerdi.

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
- 8 satırı önce Claude kontrol etti, ardından Batuhan test adları ve `Assert` satırları düzeyinde tekrar baktı. Kodun ayrıntılı incelemesi PR onayında bekleniyor.

## DIR puanı (öz değerlendirme önerisi)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| D | 3 | Görev ürün sahibinden net geldi (5–10 satır, sonuç PR #30'a); kapsamı ve satırları Claude seçti |
| I | 3 | Düzeltme kararı Batuhan'ın: bulguyu yalnızca raporlamak yerine eksik testin yazılmasını istedi. Satır seçimi ve ilk kontrol Claude'daydı |
| R | 4 | Batuhan 8 satırı kendisi de açıp test adı ve `Assert` düzeyinde doğruladı; testler yerelde koştu, tablo betikle üretildi. 5 değil: kodun ayrıntısını tam izleyemedi |

**Floor(0,8 × 3 × 3 × 4) = 28 · Bant 2.**

- **İnceleyen:** [x] Meryem CAN (PR #48)
