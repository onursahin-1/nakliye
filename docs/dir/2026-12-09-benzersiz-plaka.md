# DIR kaydı: entegrasyon testlerinde benzersiz plaka

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `test/benzersiz-plaka`

## Ne için kullanıldı?

8 Aralık'ta main'deki CI #136 (PR 33 birleştirmesi) backend işinde düştü. Düşen test
`MatchingEndpointsTests.ListingOfASuspendedShipper_IsHidden_UntilTheAccountIsReopened`, hata
`409 Bu plaka başka bir şoförün aracında kayıtlı.` idi. Testler şoför aracını
`16 MK {Random.Shared.Next(1000, 9999)}` ile kuruyordu; aynı veritabanını paylaşan iki test aynı
sayıyı çekince plaka çakışıyordu. PR 33'ün kodu backend'e dokunmuyordu; sonraki çalışma (CI #138) yeşildi.

| Dosya | Yapılan |
| --- | --- |
| `backend/tests/Nakliye.IntegrationTests/Seed.cs` | `Seed.UniquePlate(prefix)`: süreç boyunca artan sayaçla (1000'den başlar) benzersiz plaka |
| `MatchingEndpointsTests.cs`, `MarketEndpointsTests.cs`, `PreferencesEndpointsTests.cs` | Rastgele plakalar (7 yer) `Seed.UniquePlate(...)` ile değiştirildi |

Üretim kodu değişmedi. Plaka biçimi (`16 MK 1000` …) domain'deki plaka kuralına uyuyor.

## Doğrulama

- Bulut ortamında .NET yok; testler CI'da (Backend işi) çalışacak.
- **İnceleyen:** Onur ŞAHİN (PR #35'i 9 Aralık 2026'da GitHub'da onayladı)
