# DIR kaydı: UC-04 iş talebi ve UC-05 teslim ve ödeme

> **Geriye dönük kayıt.** Bu iş 10–11 Kasım 2026'da yapıldı, o sırada DIR kaydı eklenmedi. Bu dosya 7 Aralık'ta
> Mert'in kendi beyanından ve commit içeriğinden yazıldı.

- **Tarih:** 10–11 Kasım 2026
- **Commit'ler:** `c260c57` (çalışma dalı), `67e5431` (mobil UC-04, tarih testi), `eeedce8` (UC-04 ve UC-05 sunucu
  tarafı, 37 dosya)
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5 (Mert'in beyanı, 7 Aralık 2026)
- **Kullanan:** Mert GÜVENDİK
- **Dal:** `feature/UC-04-is-talebi`, `feature/UC-05-teslim-ve-odeme`. Ayrı PR'ı yok; `main`'e Faz 3 PR'larıyla
  (#16–#20) girdi.

## Ne için kullanıldı?

| Tarih | İş | YZ'nin payı | Mert'in payı |
| --- | --- | --- | --- |
| 10 Kasım | Faz 1 ve Faz 2 belgelerini hocanın Faz 2 beklentileriyle karşılaştırma; repodaki dal durumunu inceleme | Karşılaştırma ve inceleme desteği | — |
| 11 Kasım | UC-04 (iş talebi ve eşleşme) ve UC-05 (teslim ve ödeme) kodu ve testleri | Kodun büyük kısmını üretti | Hangi use case'in hangi sırayla yapılacağını ve kapsamı belirledi; kendi bilgisayarında çalıştırıp test etti, hataları geri bildirip düzelttirdi, GitHub'a yükledi |

## Doğrulama

- Mert'in beyanına göre sunucu ve mobil testlerinin hepsi geçti.
- Testler ve kalite kapıları süreçte birkaç sorun yakaladı: itiraz akışında bir hata ve karmaşıklık sınırını (10)
  aşan bir metot. Hepsi düzeltildi.
- Kod sonradan Faz 3'te yeniden düzenlendi; `main`'deki satırların çoğu artık sonraki commit'lere ait.
- **İnceleyen:** [ ] _(ayrı PR açılmadığı için kayıtlı bir inceleme yok)_
