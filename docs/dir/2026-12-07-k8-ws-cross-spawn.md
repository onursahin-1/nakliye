# DIR kaydı: K8 bağımlılık açıkları (ws, cross-spawn)

- **Tarih:** 7 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `fix/K8-ws-cross-spawn`

## Ne için kullanıldı?

`main` üzerindeki son üç CI çalışması (#113–#115) mobil işinin "Bağımlılık güvenliği (K8)" adımında kırıldı.
Paket kilit dosyası 23 Kasım'daki son yeşil çalışmadan beri değişmemişti; kırılmanın nedeni o tarihten sonra
yayımlanan yeni güvenlik uyarıları:

| Paket | Önce | Sonra | Uyarı |
| --- | --- | --- | --- |
| `cross-spawn` | 7.0.6 | 7.1.2 | GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f (1 kritik) |
| `ws` (7.x) | 7.5.13 | 7.5.14 | GHSA-37g9-w4hg-h9qr |
| `ws` (8.x) | 8.22.0 | 8.23.1 | GHSA-37g9-w4hg-h9qr |

Claude açık yolları `npm audit` ve `npm ls` ile buldu, `npm update ws cross-spawn` ile yalnızca bu iki paketi
mevcut sürüm aralıkları içinde yükseltti. Yalnızca `mobile/package-lock.json` değişti; `package.json`, izin listesi
(`audit-ci.jsonc`) ve uygulama kodu değişmedi. Prettier çalıştırılmadı.

K8 adımı kırık olduğu için 6–7 Aralık'taki yeni mobil tasarım commit'lerinde tip kontrolü, lint ve testler CI'da hiç
çalışmamıştı. Bu düzeltmeyle onlar da yeniden çalışıyor.

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| `overrides` yerine `npm update` | Kilit dosyası güncellendi | Bütün bağımlı paketlerin sürüm aralığı yeni sürümleri zaten kapsıyor |
| zod (`@expo/cli`) izin listesi | Dokunulmadı | Ayrı konu; Expo güncellemesi bekliyor |

## Doğrulama

- **Yerelde (Node 22):** `npm run audit` geçti; `typecheck` ve `lint` temiz; 50 dosyada 318 test geçti.
- **CI:** PR'da çalışacak.
- **İnceleyen:** Ebubekir ÇAVDAR (PR #26'yı 7 Aralık 2026'da GitHub'da onayladı)
