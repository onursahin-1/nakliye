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
| Kontrol (R) | 3/5 | PR'lar başka üyelerce onaylandı (Ebubekir #26 ve #31, Kaan #33, Onur #31, #35 ve #44). Neyin kontrol edildiğini yazan not #31, #35 (12 Aralık) ve #44'te var; #26 ve #33'te yok. |

**DIR 38/100 (Bant 3).** 0,8 × 4 × 4 × 3 = 38,4; ders rehberine göre aşağı yuvarlanan skor 38'dir.
