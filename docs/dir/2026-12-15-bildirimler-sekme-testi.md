# DIR kaydı: Bildirimler ekranında sekme çubuğu testi

- **Tarih:** 15 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `claude/project-thread-ehqyhq`

## Ne için kullanıldı?

6 Aralık tasarım kaydının incelemesinde (PR #66) işveren Bildirimler ekranındaki alt sekme çubuğu düzeltmesinin
(`ab5ca10`, `InboxFrame`) kendine ait bir testi olmadığı not edildi; Ebubekir ÇAVDAR onayında bu testin eklenmesini
önerdi. Meryem testin ayrı bir PR'da eklenmesine karar verdi.

| Dosya | Yapılan |
| --- | --- |
| `mobile/src/features/notifications/__tests__/NotificationsScreen.test.tsx` | İki test: onaylı işverende Bildirimler'de sekme çubuğu görünür ve "Bildirimler" seçili; onaylı şoförde (sekmeleri arasında Bildirimler yok) sekme çubuğu görünmez |

Üretim kodu değişmedi.

## Doğrulama

- Mobil Jest: 59 dosya, 374 testin hepsi geçti (önceki 372 + 2); TypeScript ve ESLint temiz.
- İşveren testi, `InboxFrame` sekme çubuğunu hiç göstermeyecek şekilde geçici olarak bozulunca düştü; yani test
  düzeltmeyi gerçekten koruyor.
- **İnceleyen:** _(PR onayından sonra doldurulacak)_
