# DIR kaydı: gereksinim → use case → test izlenebilirlik tablosu

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `docs/izlenebilirlik`

## Ne için kullanıldı?

Faz 1 Çıktıları belgesindeki gereksinim tablosu (3.1) ve use case kataloğu (4) ile test raporundaki TC matrisi
birleştirilerek her FR ve NFR için hangi testin onu sınadığını gösteren tablo üretildi.

| Dosya | İçerik |
| --- | --- |
| `tools/metrics/izlenebilirlik.py` | FR/NFR–UC eşlemesini tutar, test raporundaki TC satırlarını okur, tabloyu üretir |
| `docs/kalite/izlenebilirlik.md` | Betiğin çıktısı: FR ve NFR tabloları, Faz 1 tutarsızlıkları, açık kalanlar |
| `docs/kalite/test-raporu.md` | İlgili belgelere bağlantı eklendi |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Faz 1'de gereksinim tablosu ile UC kataloğu çeliştiğinde | Gereksinim tablosu esas alındı, çelişkiler ayrı tabloda listelendi | Hangisinin doğru olduğu ürün sahibinin kararı; YZ seçmedi |
| NFR-05 ve NFR-07 durumu | ◐ ve ✗ olarak yazıldı | Kullanılabilirlik testi ve gerçek cihaz testi yapılmadı; sonuç uydurulmadı |
| `NFR-01` içinde `FR-01` eşleşmesi | Betikte ID sınırı kontrolü | İlk sürüm NFR satırlarını FR testi sayıyordu; düzeltildi |

## Doğrulama

- Betik yeniden çalıştırıldığında aynı dosyayı üretiyor (`python3 tools/metrics/izlenebilirlik.py > docs/kalite/izlenebilirlik.md`).
- FR-01–FR-05 test raporunda doğrudan anılmıyor; yalnızca use case testleriyle kapsanıyor. Tabloda böyle gösterildi.
- **İnceleyen:** Onur ŞAHİN (PR #30'u 8 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 16)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 16 · Forum eksikleri ve izlenebilirlik** paketinin parçasıdır: forum eksikleri, H28 ve TC-72–74 (PR #28), izlenebilirlik tablosu (PR #30).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Forumdaki iddialarla repo arasındaki eksiklerden hangilerinin, hangi sırayla kapatılacağını Meryem seçti; kanıtı olmayan içeriğin (ör. kullanılmamış story point) yazılmamasına o karar verdi. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): YZ'nin hazırladığı metinleri olduğu gibi kullanmadı; kendisi gözden geçirdi, eksik gördüğü yerlerde ekip arkadaşlarına danıştı ve onların geri bildirimiyle revize etti. |
| Kontrol (R) | 4/5 | Kaan PR #28'deki H28 düzeltmesini kodda tek tek doğruladığını yazarak onayladı; PR #30'u Onur onayladı. Meryem izlenebilirlik tablosundaki eşlemeleri kendisi kontrol etti (beyanı, 12 Aralık). Batuhan 12 Aralık'ta 8 FR satırını bağımsız olarak kontrol etti ve 3 eksik eşleme buldu (FR-06, FR-11, FR-17; düzeltme PR #48). Hatalar birleştirmeden sonra bulunduğu için R 5'e çıkarılmadı. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
