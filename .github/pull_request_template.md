## Ne değişti?

<!-- Kısa açıklama. İlgili gereksinim ve use case ID'lerini yazın. -->

İlgili: FR-__ · UC-__ · Issue #__

## Sorumluluk

| Rol | Kim |
| --- | --- |
| Kod sahibi (yazan) | @ |
| Onaylayan (yazan dışında) | @ |
| Yapay zekâ kullanıldı mı? | Hayır / Evet → DIR: `docs/dir/....md` |

<!-- Onaylayan, PR'ı GitHub'da "Approve" ile onaylayan kişidir. Onay olmadan birleştirmeyin. -->

## Nasıl test edildi?

<!-- Yazılan testler, elle denenen adımlar. -->

## Bitti tanımı (Definition of Done)

- [ ] Kod bu PR ile `main`'e giriyor ve yazan dışında en az 1 üye onayladı
- [ ] CI yeşil: lint, testler ve build geçti
- [ ] Yeni kodun birim testi var (kapsam eşiği K7, %70)
- [ ] SonarCloud analizi çalıştı; yeni hata, güvenlik açığı ve tekrar yok (kapsam koşulu bilgi amaçlı, [ayrıntı](../docs/kalite/sonarcloud.md))
- [ ] PR açıklaması ilgili FR ve UC ID'sini içeriyor
- [ ] Yapay zekâ kullanıldıysa `docs/dir/` altına DIR kaydı eklendi
