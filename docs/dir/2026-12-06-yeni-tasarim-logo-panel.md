# DIR kaydı: yeni mobil tasarım, logo, yazı tipi ve yönetim paneli görünümü

> **Geriye dönük kayıt.** Bu işler 6–7 Aralık 2026'da `main`'e PR'sız gönderildi ve o sırada DIR kaydı eklenmedi
> (Ebubekir'in devir notu, madde 8.6). Bu dosya 7 Aralık'ta commit içeriğinden, `tasarim-onerileri/UYGULAMA-RAPORU.md`
> ve devir notundan yazıldı. Araç Ebubekir'in 7 Aralık'taki
> beyanıyla yazıldı. Kod 15 Aralık'ta Meryem CAN tarafından incelendi (en altta).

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
- **İnceleyen:** [x] Meryem CAN, 15 Aralık 2026 (kod ve CI incelemesi, iPhone 13'te 5 adımlık deneme; aşağıdaki inceleme bölümü)

## İnceleme: Meryem CAN (15 Aralık 2026)

Ebubekir'in 6 Aralık işleri `main`'e PR'sız girdiği için sonradan incelendi. Kayıttaki maddeleri bugünkü `main` ile
Claude (Opus 5.5, Claude Code) karşılaştırdı; Meryem karşılaştırmayı okudu ve ekranları telefonda kendisi denedi.

**Kayıttaki maddeler ve kod (Claude karşılaştırdı):**

| Madde | Bugünkü `main` | Sonuç |
| --- | --- | --- |
| Açık tema | `mobile/src/ui/theme.ts` | Var |
| Yüzen alt sekme çubuğu | `mobile/src/features/navigation/TabBar.tsx` (kayıtta yol eksik), testi `TabBar.test.ts` | Var |
| Sarı ana ekran, aktif iş kartı, "Sana yakın", haftalık kazanç | `HomeScreen.tsx`, `ActiveJobCard.tsx`, `NearCard.tsx`, `homeModel.ts`; 12 test `HomeScreen.test.tsx` | Var |
| Hesabım sekmesi (`/hesap`) | `app/hesap.tsx`, `AccountScreen.tsx` | Var; 13 Aralık'ta B3 ile yeniden çizildi (PR #55) |
| Bilet kartlı yük panosu, koyu harita | `MarketScreen.tsx`, `MapCard.tsx`, `MarketMap.tsx` | Var; şoför ekranları B3 ile yeniden çizildi (PR #58) |
| Ana ekrandan pano 100 km | `HomeScreen.tsx` (`marketHref`, `HOME_RADIUS_KM`) | Var |
| Tasarım önerileri | `tasarim-onerileri/` (29 MB) | Var |
| İşveren Bildirimler'de alt sekme çubuğu | `NotificationsScreen.tsx` (`InboxFrame`) | Var |
| Logo, simgeler, açılış ekranı | `tools/logo/make_logo.py`, `mobile/assets/*`, `mobile/src/ui/LaunchScreen.tsx` (kayıtta yol eksik), `admin/src/ui/Logo.tsx` | Var |
| Archivo / Archivo Black | `package.json`'da iki yazı tipi paketi, `mobile/src/ui/Text.tsx` | Var |
| Yönetim paneli görünümü | Panel 13 Aralık'ta B3 ile yeniden çizildi (PR #60) | Yerini B3 aldı |

Kayıttaki CI ve e2e sorunları PR #26 ve #27 ile kapandı; bugünkü `main` CI'ı yeşil (mobil 372 Jest testi, panel 89
Vitest testi, TC-50 7 senaryo).

**Telefonda deneme (Meryem, iPhone 13, Expo Go, yerel sunucu):**

| # | Bakılan | Sonuç |
| --- | --- | --- |
| 1 | Açılışta sarı açılış ekranı ve logo | Geçti |
| 2 | Archivo yazı tipi (kalın başlıklar Archivo Black) | Geçti |
| 3 | İşveren hesabıyla Bildirimler'de alt sekme çubuğu | Geçti |
| 4 | Şoför hesabıyla ana ekrandaki yük kartından pano 100 km ile açılıyor, sayı aynı | Geçti (alt sekmedeki büyüteçten açılan pano varsayılan 50 km ile açılıyor; bu beklenen davranış) |
| 5 | Hesabım sekmesi: ad, rol, telefon | Geçti |

**Bulgular (hata değil, not):**

1. Kayıtta iki dosyanın yolu eksik (`TabBar.tsx`, `LaunchScreen.tsx`); tablo doğru yolları gösteriyor.
2. İşveren Bildirimler sekme çubuğu düzeltmesinin (`ab5ca10`) kendine ait bir testi yok.
3. `tasarim-onerileri/` açık repoda 29 MB; uygulamanın parçası değil, ileride repodan çıkarılabilir.
4. Pano mesafesinin 50'den 100 km'ye çıkması PR'sız girmiş bir davranış değişikliği; kodda gerekçesi yazıyor.
5. Gerçek derlemede (EAS) açılış ekranı ve adaptif simge hâlâ denenmedi.

**Sonuç:** Kayıttaki her madde kodda bulundu, telefonda bakılan 5 adımın hepsi geçti. Kritik hata bulunmadı.
