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

## DIR puanı (Paket 15)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 15 · CI ve güvenlik bakımı** paketinin parçasıdır: K8 ws/cross-spawn (PR #26), temizlik ve arm64 ayarı (PR #33), SonarCloud (PR #31), benzersiz plaka (PR #35), Microsoft.Bcl.Cryptography sabitlemesi (PR #44).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | SonarCloud'u CI'a eklemeye Meryem karar verdi; kapı eşiğini (K7 engeller, Sonar kapsamı bilgi amaçlı) Onur'la birlikte belirledi. Bağımlılık güncellemelerinin kapsamını ve gönderimini o onayladı. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): SonarCloud kurulumunda sunulan seçenekleri inceleyip projeye uygun olanı seçti; kurulum birkaç turda ilerledi (proje formu çalışmadığı için kuruluş yolu değişti, "Analizi yürüt" izni sonradan eklendi). |
| Kontrol (R) | 4/5 | Beş PR'ın beşinde de onaylayan üye neyi kontrol ettiğini PR'a yazdı: Ebubekir #26'da lock dosyasındaki sürümleri ve K8 adımını (12 Aralık), Kaan #33'te silinen dosyaların kullanılmadığını ve CI'ı (12 Aralık), Onur #31, #35 ve #44'te. 5 değil: kontroller diff ve CI düzeyinde, bağımsız bir yeniden üretim yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
