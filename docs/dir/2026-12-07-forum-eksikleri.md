# DIR kaydı: ders forumundaki iddialarla repo arasındaki boşlukların kapatılması

- **Tarih:** 7 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `feature/UC-10-forum-eksikleri`

## Ne için kullanıldı?

Ders forumunda ekip adına verilen yanıtlar repoyla karşılaştırıldı. Repoda karşılığı olmayan maddelerden kodla ya da
belgeyle kapatılabilenler yapıldı; toplantı ve gerçek cihaz testi gibi insan gerektirenler için yalnızca boş şablon
eklendi, sayı ya da kayıt uydurulmadı.

| Konu | Yapılan |
| --- | --- |
| PR'da kod sahibi ve onaylayan | PR şablonuna **Sorumluluk** tablosu; `CONTRIBUTING.md` güncellendi |
| Ebubekir'in 5 commit'inin DIR'i | İki geriye dönük kayıt; araç Ebubekir'in beyanıyla (Claude Code, Opus 5.5) yazıldı, inceleyen alanı boş |
| Teklif kabulünde bağlantı kopması (H28) | Sunucu, aynı şoförün zaten kabul ettiği teklife ikinci kabulde aynı işi döndürüyor (önce 409). Birim, entegrasyon ve mobil test (TC-74) |
| Uygulama arka planda kapanınca bekleyen adımlar | Kuyruk zaten cihaz deposundaydı; bunu gösteren birim testi (TC-73) |
| Konum izni reddi | Test zaten vardı (UC-03 1a); test raporuna TC-72 olarak eklendi |
| YZ ve insan kodunun karmaşıklığı | `tools/metrics/mccabe_yz.py` ve [sonucu](../kalite/mccabe-yz-karsilastirma.md). Sonuç: repoda DIR kaydı olmayan kod yok, yani karşılaştırılacak YZ'siz grup yok |
| Sprint, planning poker, retrospektif | `docs/scrum/` altında boş şablonlar |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| H28 düzeltmesinin yeri | Sunucuda (idempotent kabul) | Mobil tek başına çözemez: yanıt kaybolunca işin oluştuğunu bilemez |
| Tekrar kabulde süre kontrolü | Yapılmaz | İş zaten oluşmuş; süre dolduktan sonra gelen tekrar da aynı işi görmeli |
| Ebubekir'in DIR'indeki araç adı | Önce boş bırakıldı, sonra Ebubekir'in beyanıyla dolduruldu | Devir notunda araç adı yoktu; tahmin yazılmadı |

## Doğrulama

- **Mobil (yerelde, Node 22):** yeni testler dahil `OfferScreens.test` 7/7, `offlineQueue.test` 5/5; tam sonuç PR'da.
- **Backend:** bu ortamda .NET yok; birim ve entegrasyon testleri CI'da çalışacak.
- **İnceleyen:** Berat Kaan TUNALI (PR #28'i 7 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 16)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 16 · Forum eksikleri ve izlenebilirlik** paketinin parçasıdır: forum eksikleri, H28 ve TC-72–74 (PR #28), izlenebilirlik tablosu (PR #30).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Forumdaki iddialarla repo arasındaki eksiklerden hangilerinin, hangi sırayla kapatılacağını Meryem belirledi; repoda kaydı olmayan sprint bilgilerinin ekip üyelerinden toplanmasını o istedi. |
| Yönlendirme (I) | 4/5 | Meryem'in beyanı (12 Aralık): YZ'nin hazırladığı metinleri olduğu gibi kullanmadı; kendisi gözden geçirdi, eksik gördüğü yerlerde ekip arkadaşlarına danıştı ve onların geri bildirimiyle revize etti. |
| Kontrol (R) | 4/5 | Kaan PR #28'deki H28 düzeltmesini kodda tek tek doğruladığını yazarak onayladı; PR #30'u Onur onayladı. Meryem izlenebilirlik tablosundaki eşlemeleri kendisi kontrol etti (beyanı, 12 Aralık). |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
