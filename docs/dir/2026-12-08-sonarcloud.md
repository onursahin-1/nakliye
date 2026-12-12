# DIR kaydı: SonarCloud iş akışı

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `ci/sonarcloud`

## Ne için kullanıldı?

Faz 1 bitti tanımındaki SonarCloud kalite kapısı repoda yoktu. Ekip CI'a eklemeye karar verdi (Meryem, 8 Aralık).
YZ iş akışını, kurulum belgesini ve PR şablonundaki maddeyi hazırladı.

| Dosya | İçerik |
| --- | --- |
| `.github/workflows/sonar.yml` | Backend (.NET tarayıcısı, OpenCover kapsam) ve mobil + panel (TypeScript, lcov) analizi; token yoksa atlanır |
| `docs/kalite/sonarcloud.md` | Repo sahibinin yapacağı kurulum adımları ve kalite kapısı notu |
| `.github/pull_request_template.md` | Bitti tanımına SonarCloud maddesi |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Token yoksa | İş akışı atlar, CI kırılmaz | Kurulum yapılana kadar diğer PR'lar beklemesin |
| Tek mi iki mi proje | İki (backend, web) | .NET tarayıcısı TypeScript dosyalarını kendi başına almıyor |
| Panel kapsamı | Kapsam koşulundan muaf | Panelde kapsam aracı kurulu değil; %0 görünüp kapıyı haksız kırmasın |
| Kapı eşiği (%80 / %70) | Free planda özel kapı yok; Sonar way kullanılır, kapsamı K7 (%70) engeller, Sonar'ın kapsam koşulu bilgi amaçlı | Meryem ve Onur'un kararı (8 Aralık) |
| Token kontrolü adımı | `working-directory` yalnızca analiz adımında | Onur'un incelemesi: adım checkout'tan önce `backend/` klasöründe çalışıp düşüyordu |

## Doğrulama

- YAML sözdizimi denetlendi. İş akışı gerçek token olmadan çalıştırılamadı; ilk gerçek çalışma kurulumdan sonra olacak.
- **İnceleyen:** Ebubekir ÇAVDAR ve Onur ŞAHİN (PR #31'i 8 ve 9 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 15)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 15 · CI ve güvenlik bakımı** paketinin parçasıdır: K8 ws/cross-spawn (PR #26), temizlik ve arm64 ayarı (PR #33), SonarCloud (PR #31), benzersiz plaka (PR #35), Microsoft.Bcl.Cryptography sabitlemesi (PR #44).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | SonarCloud'u CI'a eklemeye Meryem karar verdi; kapı eşiğini (K7 engeller, Sonar kapsamı bilgi amaçlı) Onur'la birlikte belirledi. Bağımlılık güncellemelerinin kapsamını ve gönderimini o onayladı. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): SonarCloud kurulumunda sunulan seçenekleri inceleyip projeye uygun olanı seçti; kurulum birkaç turda ilerledi (proje formu çalışmadığı için kuruluş yolu değişti, "Analizi yürüt" izni sonradan eklendi). |
| Kontrol (R) | 4/5 | Beş PR'ın beşinde de onaylayan üye neyi kontrol ettiğini PR'a yazdı: Ebubekir #26'da lock dosyasındaki sürümleri ve K8 adımını (12 Aralık), Kaan #33'te silinen dosyaların kullanılmadığını ve CI'ı (12 Aralık), Onur #31, #35 ve #44'te. 5 değil: kontroller diff ve CI düzeyinde, bağımsız bir yeniden üretim yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
