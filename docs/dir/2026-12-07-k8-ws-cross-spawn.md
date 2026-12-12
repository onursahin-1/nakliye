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

## DIR puanı (Paket 15)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 15 · CI ve güvenlik bakımı** paketinin parçasıdır: K8 ws/cross-spawn (PR #26), temizlik ve arm64 ayarı (PR #33), SonarCloud (PR #31), benzersiz plaka (PR #35), Microsoft.Bcl.Cryptography sabitlemesi (PR #44).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | SonarCloud'u CI'a eklemeye Meryem karar verdi; kapı eşiğini (K7 engeller, Sonar kapsamı bilgi amaçlı) Onur'la birlikte belirledi. Bağımlılık güncellemelerinin kapsamını ve gönderimini o onayladı. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): SonarCloud kurulumunda sunulan seçenekleri inceleyip projeye uygun olanı seçti; kurulum birkaç turda ilerledi (proje formu çalışmadığı için kuruluş yolu değişti, "Analizi yürüt" izni sonradan eklendi). |
| Kontrol (R) | 4/5 | Beş PR'ın beşinde de onaylayan üye neyi kontrol ettiğini PR'a yazdı: Ebubekir #26'da lock dosyasındaki sürümleri ve K8 adımını (12 Aralık), Kaan #33'te silinen dosyaların kullanılmadığını ve CI'ı (12 Aralık), Onur #31, #35 ve #44'te. 5 değil: kontroller diff ve CI düzeyinde, bağımsız bir yeniden üretim yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
