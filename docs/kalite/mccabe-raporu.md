# Faz 4 (iii) · Modül bazında McCabe karmaşıklığı

- **Tarih:** 21 Kasım 2026
- **Ölçülen kod:** `feature/FR-16-bildirimler` dalı (UC-01–UC-15 ve FR-16 bildirimler)
- **Hazırlayan:** Berat Kaan TUNALI (Claude yardımıyla; DIR kaydı `docs/dir/2026-11-21-faz4-mccabe.md`)
- **Ham tablolar:** [`mccabe-olcum.md`](mccabe-olcum.md). Yeniden üretmek için:

```bash
pip install lizard==1.26.1
python tools/metrics/mccabe.py > docs/kalite/mccabe-olcum.md
```

## 1. Yöntem

McCabe karmaşıklığı (cyclomatic complexity, V(G)), bir fonksiyonun kontrol akış grafiğindeki bağımsız yol sayısıdır
[1]:

> V(G) = E − N + 2 = karar noktası sayısı + 1

Karar noktaları şunlardır: `if`, `else if`, döngüler, `case`, `catch`, `&&`, `||`, `?:` ve `??`. Değer aynı zamanda
dal kapsamı için gereken **en az test senaryosu** sayısını verir (temel yol testi [2]).

| Değer | Yorum (SEI sınıflandırması) | Bizim kuralımız |
| --- | --- | --- |
| 1–10 | Basit, düşük risk | İzin verilir |
| 11–20 | Orta karmaşık, orta risk | CI kırmızı (NFR-06) |
| 21–50 | Karmaşık, yüksek risk | — |
| > 50 | Test edilemez | — |

Projede iki ölçüm var:

1. **Kalite kapısı (her PR'da):**
   - Backend: .NET kod analizi `CA1502`, eşik 10 (`backend/CodeMetricsConfig.txt`).
   - Mobil ve panel: ESLint `complexity` kuralı, en fazla 10.
   - Eşik aşılırsa build kırılır.
2. **Rapor (bu belge):** `lizard` aracı [3] ile üç uygulama aynı kurallarla ölçüldü. Testler, EF migration'ları
   (üretilmiş kod) ve test yardımcıları ölçüme alınmadı. Modül, backend'de *katman · klasör*, mobil ve panelde
   *özellik klasörü* olarak tanımlandı.

## 2. Sonuçlar

**1.984 fonksiyon, 13.830 satır kod (NLOC). Hiçbir fonksiyon 10'u aşmıyor.**

| Bant | 1–4 | 5–7 | 8–10 | > 10 |
| --- | ---: | ---: | ---: | ---: |
| Fonksiyon | 1.796 (%90,5) | 158 (%8,0) | 30 (%1,5) | 0 |

Katman ve uygulama bazında:

| Bölüm | Fonksiyon | Ort. CCN | En yüksek | 8–10 arası |
| --- | ---: | ---: | ---: | ---: |
| Backend · Domain | 167 | 1,39 | 6 | 0 |
| Backend · Application | 248 | 2,73 | 8 | 5 |
| Backend · Infrastructure | 165 | 1,67 | 8 | 2 |
| Backend · Api | 47 | 1,77 | 4 | 0 |
| Mobil | 1.069 | 1,98 | 10 | 18 |
| Yönetici paneli | 288 | 2,11 | 10 | 5 |

Klasör düzeyindeki ayrıntı (58 modül) ham tablolarda.

## 3. Yorum

**Katmanlar beklendiği gibi ayrışıyor.**
- **Domain (ort. 1,39):** En sade katman. Kurallar `Guard` yardımcısıyla tek satırlık kontrollere bölünmüş. Durum
  geçişleri `if` zinciri yerine bir tabloyla (`Job.AllowedTransitions`) tanımlandığı için `Job` sınıfı en çok kuralı
  taşıdığı hâlde en yüksek değeri 4.
- **Application (ort. 2,73):** İş akışının kurulduğu katman olduğu için en yüksek ortalama burada. Yine de en yüksek
  değer 8. Akışlar küçük özel metotlara bölünmüş: ör. `DisputeService.DecideAsync` (2) doğrulamayı
  `ValidateDecision`'a (6), para hareketini `MovePaymentAsync`'e bırakıyor.
- **Infrastructure ve Api (≤ 1,8):** Ayrıntıyı EF Core ve ASP.NET üstleniyor. Uç noktalar yalnızca servis çağırıyor.

**Kullanıcı arayüzünde değerler daha yüksek, ama nedeni dallanan mantık değil, ekran koşulları.**
- 8–10 bandındaki 23 arayüz fonksiyonunun çoğu React bileşeni: `Results`, `DocumentsForm`, `SheetBody`, `ListingForm`.
- Puanı yükselten şey JSX içindeki "yükleniyor / hata / boş / veri" koşulları (`cond ? <A/> : null`).
- Bu kod okunması kolay olsa da her koşul ayrı bir ekran durumu demek ve ayrı bir test gerektiriyor. Bileşen testleri
  bu durumları tek tek kapsıyor (ör. `MarketScreen.test.tsx`: sonuç yok, konum izni yok, uygun olmayan ilan).

**Eşiğe en yakın fonksiyonlar (CCN 10):**

| Fonksiyon | Neden 10 | Öneri |
| --- | --- | --- |
| `historyText` (panel) | 7 kollu `switch` + iki `??` | Bir kayıt (`Record<kind, (item) => string>`) tablosuna çevrilebilir. McCabe `switch`'i her kol için cezalandırır; bilişsel yükü düşük |
| `Results` (mobil, yük pazarı) | Liste / harita sekmesi + yükleniyor / hata / boş / profil eksik durumları | Durumları `ResultState` bileşenine ayırmak |

**Bu çalışmada yapılan iyileştirme:**
- Ölçüm, bu sprintte yazılan panel karar formunu (`DecisionFormCard`) **10** olarak gösterdi.
- Form mantığı `useDecisionForm` hook'una; onay penceresi ve tutar alanı ayrı bileşenlere taşındı. Değer **8**'e indi
  (hook 3, bileşenler 1).
- Testler değişmeden geçti (panel 69/69). Bu, ölçümün sadece rapor için değil, refactor kararı için de kullanıldığını
  gösteriyor.

## 4. Örnek: McCabe sayısından test senaryosuna

`RatingService.EnsureCanRate` (UC-06) üç `if` içerir:

```
V(G) = 3 karar + 1 = 4  →  en az 4 bağımsız yol
```

| Yol | Koşul | Test |
| --- | --- | --- |
| 1 | İş tamamlanmamış → 409 | `UnfinishedJob_CannotBeRated` |
| 2 | 7 günlük süre dolmuş → 409 | `RatingWindow_ClosesSevenDaysAfterCompletion` |
| 3 | Aynı işe zaten puan verilmiş → 409 (TC-09) | `SecondRatingForTheSameJob_IsConflict` |
| 4 | Hepsi geçti → puan kaydedilir | `BothSides_RateEachOther_AndTheProfileAverageIsUpdated` |

Dört yolun dördü de birim testlerle kapsanıyor. Süre koşulu ayrıca sınır değerle de test edildi (7 gün ve 7 gün + 1 dk).

## 5. Ölçümün sınırları

- **Araçlar küçük farklarla sayar.**
  - lizard, C#'taki tek satırlık ifade gövdeli üyelerde (`=> a && b && c`) mantıksal operatörleri saymıyor. Ör.
    `DisputeService.IsValidPartial` lizard'a göre 1, gerçekte 4.
  - Bu yüzden backend için bağlayıcı ölçüm derleyici tabanlı `CA1502`. lizard ise üç uygulamayı tek tabloda
    karşılaştırmak için kullanıldı. İki ölçüm de 10 eşiğinin aşılmadığını gösteriyor.
- **McCabe okunabilirliği tam ölçmez.** `switch` tabloları yüksek, iç içe döngüler ise olduğundan düşük görünebilir.
  Bilişsel karmaşıklık (cognitive complexity) gibi tamamlayıcı ölçütler sonraki fazda değerlendirilebilir.
- **Düşük değer, iyi test anlamına gelmez.** Kapsam ayrı bir kapıyla denetleniyor: K7, backend Domain + Application
  satır kapsamı ≥ %70.

## 6. Sonuç

- Tüm modüller McCabe'nin "basit" bandında (≤ 10). Fonksiyonların %90,5'i 1–4 aralığında.
- Eşik her PR'da otomatik denetlendiği için karmaşıklık proje büyüdükçe artmadı: UC-06 ve UC-14 eklendikten sonra da
  aşan fonksiyon yok. İlk ölçümden (UC-14 dalı, 1.672 fonksiyon) bu yana UC-09, UC-10, UC-11, UC-13, UC-15 ve FR-16
  eklendi; ortalama ve bantların oranı neredeyse aynı kaldı. Yeni bildirim modülü (98 fonksiyon) en fazla 7.
- Eşiğe yakın iki fonksiyon için öneriler yukarıda. Bu sprintte biri düzeltildi.

## Kaynaklar

1. T. J. McCabe, "A Complexity Measure," *IEEE Transactions on Software Engineering*, vol. SE-2, no. 4, pp. 308–320, 1976.
2. A. H. Watson ve T. J. McCabe, *Structured Testing: A Testing Methodology Using the Cyclomatic Complexity Metric*,
   NIST Special Publication 500-235, 1996.
3. T. Yin, *lizard: A simple code complexity analyser*, sürüm 1.26.1. https://github.com/terryyin/lizard
4. Microsoft, "CA1502: Avoid excessive complexity," .NET kod analizi belgeleri.
