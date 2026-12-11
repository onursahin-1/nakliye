# DIR kaydı: Microsoft.Bcl.Cryptography güvenlik açığı (NuGet denetimi)

- **Tarih:** 11 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `claude/project-thread-ehqyhq`

## Ne için kullanıldı?

11 Aralık'ta elle başlatılan yük testi (`perf.yml`, çalışma 48829957841) ve PR #44'ün CI'ı backend derlemesinde
kırıldı: `NU1903: Package 'Microsoft.Bcl.Cryptography' 10.0.2 has a known high severity vulnerability`
(GHSA-jhxf-6qff-p2jg). Kod değişmemişti; 10 Aralık'taki (01:39 TSİ) `main` çalışması yeşildi. Neden, sonradan yayımlanan yeni
güvenlik uyarısı. NuGet denetimi (`NuGetAudit`, seviye high) uyarıyı hata saydığı için kapı doğru çalıştı.

NuGet kaydına göre 10.0.0–10.0.15 açıklı, 10.0.16 düzeltilmiş sürüm. Paket projede doğrudan kullanılmıyor, başka
paketler üzerinden geliyor.

| Dosya | Yapılan |
| --- | --- |
| `backend/Directory.Packages.props` | `CentralPackageTransitivePinningEnabled` açıldı; `Microsoft.Bcl.Cryptography` 10.0.16'ya sabitlendi |

## Doğrulama

- Bulut ortamında .NET yok; derleme ve testler CI'da (Backend işi) çalışacak. Yük testi birleştirmeden sonra
  yeniden başlatılacak.
- **İnceleyen:** Onur ŞAHİN (PR #44'ü 12 Aralık 2026'da onayladı; sabitlemeyi ve PR'daki yeşil CI, ZAP ve TC-50
  çalışmalarını kontrol ettiğini yazdı)
