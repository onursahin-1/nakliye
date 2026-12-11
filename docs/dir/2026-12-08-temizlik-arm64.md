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
