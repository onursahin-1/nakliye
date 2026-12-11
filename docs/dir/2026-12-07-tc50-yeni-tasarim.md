# DIR kaydı: TC-50 uçtan uca testlerinin yeni tasarıma uyarlanması

- **Tarih:** 7 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `test/TC-50-yeni-tasarim`

## Ne için kullanıldı?

6–7 Aralık'taki yeni mobil tasarımdan sonra PR #26'nın CI'ında TC-50'nin üç senaryosu düştü (iki telefon, itiraz,
şoför yolculuğu). Claude CI günlüklerinden kök nedeni çıkardı:

| Testteki seçici | Yeni tasarımda ne oldu | Sonuç |
| --- | --- | --- |
| `getByRole('button', { name: 'İşi aç' })` | Ana sayfaya `ActiveJobCard` geldi; etiketi "Aktif iş: …. İşi aç" | Playwright adı parça olarak eşlediği için arkada kalan (görünmeyen) ana sayfa kartını seçip bekliyordu |
| `getByRole('button', { name: 'Bursa → Ankara' })` | Ana sayfadaki yakın ilan kartı (`NearCard`) "Bursa → Ankara, …" etiketi taşıyor | Aynı şekilde yanlış (gizli) kart seçiliyordu |

Düzeltme: altı seçiciye `exact: true` eklendi; "Bursa → Ankara" tıklamaları da diğer adımlar gibi `shown()` ile
görünür olana sınırlandı. Uygulama kodu ve test senaryolarının adımları değişmedi. Prettier çalıştırılmadı.

## Doğrulama

- **Yerelde:** `tsc --noEmit` temiz, `playwright test --list` 7 senaryoyu buluyor. Docker olmadığı için senaryolar
  yerelde koşturulmadı.
- **CI:** PR'da "Uçtan uca test" işi.
- **İnceleyen:** Ebubekir ÇAVDAR (PR #27'yi 7 Aralık 2026'da GitHub'da onayladı)
