# DIR kaydı: yeni mobil tasarım, logo, yazı tipi ve yönetim paneli görünümü

> **Geriye dönük kayıt.** Bu işler 6–7 Aralık 2026'da `main`'e PR'sız gönderildi ve o sırada DIR kaydı eklenmedi
> (Ebubekir'in devir notu, madde 8.6). Bu dosya 7 Aralık'ta commit içeriğinden, `tasarim-onerileri/UYGULAMA-RAPORU.md`
> ve devir notundan yazıldı. Araç Ebubekir'in 7 Aralık'taki
> beyanıyla yazıldı; inceleyen alanı hâlâ boş.

- **Tarih:** 5–7 Aralık 2026
- **Commit'ler:** `cd73467` (mobil yeni tasarım), `2f1fe57` (tasarım önerileri ve görseller), `ab5ca10` (Bildirimler
  sekme çubuğu düzeltmesi), `2d9f9bf` (logo, açılış ekranı, Archivo yazı tipi, panel)
- **YZ aracı:** Claude Code (Anthropic), model Claude Opus 5.5 (Ebubekir'in beyanı, 7 Aralık 2026)
- **Kullanan:** Ebubekir ÇAVDAR
- **Dal:** `ebubekir` → doğrudan `main` (PR yok, inceleme yok)

## Ne yapıldı?

- **Mobil tema ve ekranlar (`cd73467`):** açık tema (`ui/theme.ts`), yüzen alt sekme çubuğu (`TabBar.tsx`), sarı ana
  ekran, aktif iş kartı, "Sana yakın" listesi, Hesabım sekmesi (`/hesap`), bilet kartlı yük panosu, koyu harita,
  Taleplerim'de haftalık kazanç. Davranış değişikliği: ana ekrandan pano 100 km ile açılıyor (önce 50 km).
- **Tasarım önerileri (`2f1fe57`):** 14 HTML tasarım önerisi, PDF (~9,5 MB) ve PNG görseller.
- **Bildirimler (`ab5ca10`):** işveren rolünde alt sekme çubuğu görünmüyordu; `InboxFrame` ile düzeltildi.
- **Marka (`2d9f9bf`):** `tools/logo/make_logo.py` ile logo ve simgeler; sarı açılış ekranı (`LaunchScreen.tsx`);
  Archivo / Archivo Black yazı tipi ve `ui/Text.tsx` sarmalayıcısı; yönetim panelinde yeni görünüm (`admin/src/index.css`).

## Doğrulama

- Devir notuna göre (yerelde): mobil `tsc`, lint, jest temiz (50 dosya, 318 test); panel `tsc`, eslint, vitest (73),
  build temiz. Android emülatörde ekranlara bakıldı.
- **Denenmeyenler (devir notu):** iOS; gerçek derlemede açılış ekranı ve adaptif simge; işveren ekranları yeni yazı
  tipiyle; uyuşmazlık, puanlama, ilan ayrıntısı, teslim fotoğrafı ekranları; panelde başvuru inceleme ve itiraz karar
  sayfaları.
- **CI:** mobil K8 adımı kırık olduğu için bu commit'lerin mobil testleri CI'da önce hiç çalışmadı; PR #26 ile açıldı.
  e2e seçicileri yeni kartlarla çakıştı, PR #27 ile düzeltildi ([kayıt](2026-12-07-tc50-yeni-tasarim.md)).
- **İnceleyen:** [ ] _(kod `main`'e PR'sız girdi)_
