# DIR kaydı: use case akışlarını tamamlama ve çift ödeme düzeltmesi

- **Tarih:** 22 Kasım 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Berat Kaan TUNALI (inceleme bekliyor)
- **Dal:** `feature/uc-akis-tamamlama` (`feature/moderasyon-ve-fotograflar` üzerine) · PR #19

## Ne için kullanıldı?

Kişi "ilerle" dedi. Claude, Use Case Spesifikasyonları belgesindeki her alternatif akışı kodla karşılaştırdı ve
karşılığı olmayan adımları çıkardı:

| Akış | Önce | Şimdi |
| --- | --- | --- |
| UC-04 4a, UC-10 6a: süresi dolan talep ve teklif | Biri ekranı açınca düşüyordu, bildirim yoktu | Arka plan servisi dakikada bir düşürüyor, karşı tarafa bildiriyor |
| UC-05 4b: 48 saat otomatik onay | Biri işi açınca çalışıyordu; açılmazsa ödeme aktarılmıyordu | Arka plan servisi onaylıyor, ödemeyi aktarıyor |
| UC-05 adım 5: makbuz | Yoktu | Tamamlanan işte makbuz; itirazla bitende karar tutarları |
| UC-12 adım 1: "Yükleme noktasındayım" | Yoktu | Var; işverene bildirim |
| UC-12 3a: gecikme bildirimi | Yoktu | Tahmini varış ve neden; işverene bildirim, iş ekranında görünür |
| UC-03 3a, UC-11 2a: boş listede bildirim önerisi | "FR-16 ile gelecek" yazıyordu | Bildirim geldiği söyleniyor |

**Bulunan hata (H14):** Süre servisi tasarlanırken bir eksik fark edildi: ödeme tablosunda bir işe aynı türde iki kayıt
yazılmasını engelleyen bir kısıt yoktu. Aynı anda iki teslim onayı gelirse (çift dokunma ya da otomatik onayla çakışma)
şoföre iki ödeme yazılabilirdi. Bu NFR-04'ün ihlali. Düzeltme üç katmanlı:

1. Veritabanında (iş, ödeme türü) tekil indeks.
2. Sahte ödeme servisi aynı emanet için idempotent; gerçek sağlayıcıda idempotency anahtarına karşılık geliyor.
3. Eşzamanlılık entegrasyon testi: iki istek aynı anda gelir, biri 200 alır, biri 409, tek ödeme kaydı yazılır.

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Gecikme süresi seçimi | Saat girmek yerine "30 dk / 1 sa / 2 sa / 4 sa / 1 gün" | Şoför yolda; tek dokunuş |
| Gecikme nedeni | 5–300 karakter, işveren iş ekranında görür; bildirim metnine girmez | Kilit ekranı (NFR-03) |
| Tahmini varış sınırı | En fazla 7 gün sonrası | Mantıksız girişleri engellemek |
| Makbuz | Sunucu verisinden uygulamada oluşturuluyor; ayrı belge (PDF) yok | Ödeme simüle; gerçek makbuz sağlayıcıdan gelir |
| Süre servisi aralığı | 60 sn | Bildirim gecikmesi en fazla 1 dakika |
| UC-12 4a (çevrimdışı kuyruk) | Yapılmadı | Fotoğraflı adımların cihazda saklanması ve sunucunun istemci saatine güvenmesi ayrı bir tasarım kararı gerektiriyor ; PR #20'de yapıldı ([kayıt](2026-11-22-denetim-ve-akislar.md)) |

## Doğrulama

- **CI (PR #19):** İlk çalışmada yeşil. Birim 386, entegrasyon 92 (iki migration gerçek PostgreSQL üzerinde uygulandı),
  mimari 4.
- **Mobil ve panel:** Mobil 276, panel 72; lint, tip ve 44 px denetimi temiz.
- **ZAP:** Yeni uçlar (`/arrived`, `/delay`) dahil 120/120.
- **Elle deneme:** Telefonda deneme yapılmadı: [ ]
- **İnceleyen:** [ ]

## Geriye dönük inceleme (12 Aralık 2026)

Paket 10'un 21–22 Kasım kodu, Onur ŞAHİN tarafından geriye dönük incelendi ([PR #47](https://github.com/onursahin-1/nakliye/pull/47)): H22, H24 ve H25'in testleri düzeltmeyle ve düzeltme kaldırılarak çalıştırıldı (düzeltmeyle geçiyor, düzeltme olmadan kırılıyor); TC-50'nin #21, #22 ve #44 CI koşularında geçtiği kontrol edildi. Bu, paket düzeyinde örneklemeli bir incelemedir; bu kaydın her maddesini tek tek kapsamaz. Paket 10'un R puanı bu incelemeyle 3'ten 4'e çıktı (DIR 38 → 51, Bant 3).
