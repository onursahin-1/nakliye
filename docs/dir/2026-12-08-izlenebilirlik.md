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
