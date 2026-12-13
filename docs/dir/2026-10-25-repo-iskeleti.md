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

Bu kayıt, 11 Kasım YZ kullanım beyanındaki **Paket 7**'nin parçasıdır ("Kod: kayıt, onay, tercihler, ilan ve yük
arama — UC-07, 08, 01, 02, 03"). Paketin altı kaydı (repo iskeleti, UC-07, UC-08, UC-01, UC-02, UC-03) tek puan alır.

**Paket 7 güncellemesi: 28 → 38 → 64.** 11 Kasım beyanında D 4 · I 3 · R 3 → DIR 28 (Bant 2) önerilmişti. 12 Aralık 2026'da
Onur'un teyidiyle I 3'ten 4'e çıktı: UC-02 ilan formu, Onur'un elle testinden sonra yeniden yaptırıldı (5 adım, tek arama
kutusu, saat çarkı, ilan detayı; UC-02 kaydındaki "Revizyon: ilan formu v2" bölümü). D ve R değişmedi.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Kapsamı ve sırayı ben belirledim; kararları ekiple verdik, Claude seçenekleri ve gerekçelerini sundu. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; elle denemede çıkan sorunları düzelttirdim, UC-02 formunu kendi denememden sonra yeniden yaptırdım. |
| Kontrol (R) | 5/5 | Testler yerelde geçti, akışları web'de gerçek API ile denedim. 13 Aralık 2026'da use case sahibi Batuhan UC-03'ü inceleyip akışı denedi (PR #50); R, Onur'un kararıyla 3'ten 5'e çıktı. PR #1–#4 onaysız birleşmişti; diğer kayıtların incelemesi GitHub'da yok. |

**DIR 64/100 (Bant 4).** 0,8 × 4 × 4 × 5 = 64 (13 Aralık 2026, R 3 → 5; önceki: 38, Bant 3; 11 Kasım: 28, Bant 2).

- **İnceleyen:** GitHub'da kayıtlı inceleme yok; iskelet PR açılmadan `main`'e yazıldı.
