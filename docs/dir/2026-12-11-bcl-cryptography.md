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

## DIR puanı (Paket 15)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 15 · CI ve güvenlik bakımı** paketinin parçasıdır: K8 ws/cross-spawn (PR #26), temizlik ve arm64 ayarı (PR #33), SonarCloud (PR #31), benzersiz plaka (PR #35), Microsoft.Bcl.Cryptography sabitlemesi (PR #44).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | SonarCloud'u CI'a eklemeye Meryem karar verdi; kapı eşiğini (K7 engeller, Sonar kapsamı bilgi amaçlı) Onur'la birlikte belirledi. Bağımlılık güncellemelerinin kapsamını ve gönderimini o onayladı. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): SonarCloud kurulumunda sunulan seçenekleri inceleyip projeye uygun olanı seçti; kurulum birkaç turda ilerledi (proje formu çalışmadığı için kuruluş yolu değişti, "Analizi yürüt" izni sonradan eklendi). |
| Kontrol (R) | 4/5 | Beş PR'ın beşinde de onaylayan üye neyi kontrol ettiğini PR'a yazdı: Ebubekir #26'da lock dosyasındaki sürümleri ve K8 adımını (12 Aralık), Kaan #33'te silinen dosyaların kullanılmadığını ve CI'ı (12 Aralık), Onur #31, #35 ve #44'te. 5 değil: kontroller diff ve CI düzeyinde, bağımsız bir yeniden üretim yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
