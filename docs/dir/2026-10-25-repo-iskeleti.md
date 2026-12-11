# DIR kaydı: Repo iskeleti, CI ve mimari

- **Tarih:** 25 Ekim 2026
- **Faz / sprint:** Faz 2 · Sprint 1
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Onur ŞAHİN

## Ne için kullanıldı?

- Clean Architecture katman yapısının ve klasör düzeninin önerilmesi
- Backend (.NET 10), mobil (Expo) ve yönetici paneli (React + Vite) iskeletinin oluşturulması
- Docker Compose, GitHub Actions CI ve kalite kapılarının (mimari testleri, McCabe eşiği) kurulması
- Örnek alan modeli: `Job` durum makinesi ve testleri

## Ekibin katkısı ve doğrulaması

- Teknoloji yığını ve mimari karar ekip tarafından verildi; YZ alternatifleri ve gerekçeleri sundu.
- İskelet 25 Ekim'de doğrudan `main` dalına yazıldı; ekibin ayrı bir gözden geçirme kaydı yok.
- Aynı gün Onur'un eklediği değişiklikler: ekip üyeleri README ve DIR kayıtlarına eklendi (`cdf2305`); `main` koruması
  yerine "dal + PR" takım kuralı yazıldı (`268efae`); 15 tabloluk veri modeli (`123d8df`), K7 kapsam ve K8 bağımlılık
  güvenliği kapıları (`d2e15cb`) ve use case süre kuralları (`d7c67d1`) eklendi.
- Tüm testler yerelde ve CI'da çalıştırılarak doğrulandı.

## DIR alanları

Bu kayıt, Onur'un 25–27 Ekim kod çalışmalarını kapsayan **Paket 13**'ün parçasıdır. Paketin altı kaydı
(repo iskeleti, UC-07, UC-08, UC-01, UC-02, UC-03) tek puan alır. Puanlar ve gerekçeler Onur'un 12 Aralık 2026 teyididir.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Kapsamı ve sırayı ben belirledim; kararları ekiple verdik, Claude seçenekleri ve gerekçelerini sundu. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; elle denemede çıkan sorunları düzelttirdim, UC-02 formunu kendi denememden sonra yeniden yaptırdım. |
| Kontrol (R) | 3/5 | Testler yerelde geçti, akışları web'de gerçek API ile denedim; ama PR #1–#4 GitHub'da onaysız birleşti, use case sahiplerinin incelemesi kayda geçmedi. |

**DIR 38/100 (Bant 3).** 0,8 × 4 × 4 × 3 = 38,4; ders rehberine göre aşağı yuvarlanan skor 38'dir.

- **İnceleyen:** GitHub'da kayıtlı inceleme yok; iskelet PR açılmadan `main`'e yazıldı.
