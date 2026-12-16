# DIR kaydı: Telefonda uçtan uca test sonuçlarının kaydedilmesi

- **Tarih:** 16 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda; ön oturumda OpenAI Codex
- **Kullanan:** Meryem CAN
- **Dal:** `claude/project-thread-ehqyhq`

## Ne için kullanıldı?

- Claude, protokolden (`docs/kalite/uctan-uca-testi.md`) testi yürütenlerin dolduracağı bir form hazırladı.
- Ön oturumda OpenAI Codex iki iOS simülatörü ve Chrome paneliyle protokolü yürüttü ve sonuçları forma yazdı. Arayüzden
  yapılamayan adımları "denenmedi" olarak işaretledi.
- Meryem CAN ve Onur ŞAHİN protokolü okulda kendi iPhone'larında uyguladı. Sonuçları Meryem forma işledi.
- Claude bu sonuçları protokolün "Sonuç" tablosuna ve test raporuna aktardı.

| Dosya | Yapılan |
| --- | --- |
| `docs/kalite/uctan-uca-testi.md` | Sonuç tablosuna üç satır (iki telefon, bir simülatör ön oturumu) ve kapsam notu |
| `docs/kalite/test-raporu.md` | Test özeti, NFR-07 satırı ve elle testler tablosu güncellendi |

Uygulama kodu değişmedi.

## Doğrulama

- Telefon sonuçları testi yapan iki kişinin kaydıdır. Claude cihazlarda test yapmadı. Sonuçları forma göre aktardı ve
  hesapları kontrol etti: 35.890 TL × %3 = 1.076,70 TL; 35.890 − 1.076,70 = 34.813,30 TL.
- Simülatör satırında yalnızca arayüzden doğrulanan adımlar "geçti" sayıldı.
- **İnceleyen:**
