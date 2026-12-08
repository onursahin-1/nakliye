# DIR kaydı: SonarCloud iş akışı

- **Tarih:** 8 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN (inceleme bekliyor)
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
| Kapı eşiği (%80 / %70) | Ekibe bırakıldı | Ürün kararı |

## Doğrulama

- YAML sözdizimi denetlendi. İş akışı gerçek token olmadan çalıştırılamadı; ilk gerçek çalışma kurulumdan sonra olacak.
- **İnceleyen:** [ ]
