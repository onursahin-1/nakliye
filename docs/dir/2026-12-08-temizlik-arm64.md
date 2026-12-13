# DIR kaydı: küçük temizlikler ve Apple Silicon için Docker ayarı

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `chore/temizlik-ve-arm64`

## Ne için kullanıldı?

Devir notundaki küçük açık maddeler ve telefon denemesinde çıkan bir kurulum sorunu.

| Dosya | Yapılan | Gerekçe |
| --- | --- | --- |
| `mobile/hata.txt` | Silindi | 11 Kasım'da yanlışlıkla eklenmiş eski Jest çıktısı; hiçbir yerden kullanılmıyor |
| `admin/src/ui/icons.tsx` | Kullanılmayan `ShieldIcon` kaldırıldı | 6 Aralık panel tasarımından kalmıştı |
| `docker-compose.yml` | `db` servisine `platform: linux/amd64` | `postgis/postgis` imajının arm64 sürümü yok; M serisi Mac'te `docker compose up` ilk denemede duruyordu (8 Aralık, Meryem'in Mac'i). Intel ve Linux'ta etkisi yok |

## Doğrulama

- Panel: lint temiz, Vitest 10 dosya / 73 test geçti, derleme başarılı.
- Docker ayarı Meryem'in M serisi Mac'inde aynı imajla elle denendi (API `/health/ready` → Healthy). Değişiklikten sonra `docker compose up` yeniden denenmedi.
- **İnceleyen:** Berat Kaan TUNALI (PR #33'ü 8 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 15)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 15 · CI ve güvenlik bakımı** paketinin parçasıdır: K8 ws/cross-spawn (PR #26), temizlik ve arm64 ayarı (PR #33), SonarCloud (PR #31), benzersiz plaka (PR #35), Microsoft.Bcl.Cryptography sabitlemesi (PR #44).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | SonarCloud'u CI'a eklemeye Meryem karar verdi; kapı eşiğini (K7 engeller, Sonar kapsamı bilgi amaçlı) Onur'la birlikte belirledi. Bağımlılık güncellemelerinin kapsamını ve gönderimini o onayladı. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): SonarCloud kurulumunda sunulan seçenekleri inceleyip projeye uygun olanı seçti; kurulum birkaç turda ilerledi (proje formu çalışmadığı için kuruluş yolu değişti, "Analizi yürüt" izni sonradan eklendi). |
| Kontrol (R) | 4/5 | Beş PR'ın beşinde de onaylayan üye neyi kontrol ettiğini PR'a yazdı: Ebubekir #26'da lock dosyasındaki sürümleri ve K8 adımını (12 Aralık), Kaan #33'te silinen dosyaların kullanılmadığını ve CI'ı (12 Aralık), Onur #31, #35 ve #44'te. 5 değil: kontroller diff ve CI düzeyinde, bağımsız bir yeniden üretim yok. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
