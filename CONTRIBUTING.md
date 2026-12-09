# Katkı kuralları

Ekip Scrum ile 2 haftalık sprintlerle çalışır. Backlog GitHub Projects'tedir; her issue bir fonksiyonel gereksinim (FR) veya use case (UC) ID'si taşır.

## Dal (branch) stratejisi: GitHub Flow

- `main`'e doğrudan push yapılmaz (takım kuralı; GitHub'da teknik olarak zorlanmıyor).
- Her iş kendi dalında yapılır ve pull request ile birleştirilir.
- Dal adı: `<tür>/<ID>-<kısa-açıklama>`
  - `feature/FR-07-yaricap-arama`
  - `fix/UC-04-cift-eslesme`
  - `test/UC-05-teslim-onayi`
  - `docs/faz-2-test-plani`

## Commit mesajları: Conventional Commits

```
feat(ilan): yarıçapa göre ilan araması (FR-07)
fix(eslesme): aynı ilan için ikinci eşleşmeyi engelle (UC-04)
test(job): durum geçişleri için birim testleri
docs: Faz 2 kalite kapıları
```

Türler: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `ci`.

## Pull request

1. PR şablonundaki bitti tanımı maddelerinin hepsi işaretlenmeden birleştirme yapılmaz.
2. Kodu yazan dışında en az 1 ekip üyesi inceler ve GitHub'da "Approve" ile onaylar. PR açıklamasındaki **Sorumluluk** tablosuna kod sahibi (yazan) ve onaylayan yazılır.
3. CI'daki tüm işler yeşil olmalı (lint, test, build, mimari testleri, McCabe eşiği).

## Kod kuralları

- **Katman kuralı:** Domain hiçbir katmana bağlı değildir; Application yalnızca Domain'i bilir; Infrastructure, Application'daki arayüzleri uygular. `Nakliye.ArchitectureTests` bu kuralı denetler.
- **Karmaşıklık:** Fonksiyon/metot başına McCabe karmaşıklığı en fazla 10. Backend'de CA1502, mobil ve panelde ESLint `complexity` kuralı aşılırsa build kırılır.
- **Mobil:** Ekranlar (`src/app`) API'yi doğrudan çağırmaz; `src/features` içindeki hook'ları kullanır. Sunucu verisi TanStack Query'de, yalnızca istemci durumu Zustand'da tutulur.

## Yapay zekâ kullanımı (DIR)

Ders kuralı gereği her yapay zekâ kullanımı beyan edilir. Kullandığınız her iş için `docs/dir/` altına bir kayıt ekleyin ve PR'da işaretleyin.
