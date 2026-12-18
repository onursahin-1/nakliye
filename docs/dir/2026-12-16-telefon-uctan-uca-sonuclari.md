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
- **İnceleyen:** Onur ŞAHİN (PR #72 onayı, 16 Aralık; inceleme notu 18 Aralık). Notu: "`docs/kalite/uctan-uca-testi.md`
  Sonuç tablosundaki kendi satırımı kendi denememle karşılaştırdım. iPhone 17 Pro (iOS 27.3), A–E 21/21, itiraz ve panel
  5/5, 0 hatalı; D5'in yaklaşık 1 sn sürmesi ve C1/E1'deki 35.890 TL navlun, 1.076,70 TL platform payı, 34.813,30 TL
  şoför payı benim sonuçlarımla aynı. Simülatör ön oturumu satırına da baktım: telefon sonuçlarından ayrı tutulmuş,
  yalnızca arayüzden geçen 6/21 ve 2/5 adımı sayıyor, API ile kontrol edilen adımlar ve simülatörde denenemeyenler
  notta açıkça yazıyor."
