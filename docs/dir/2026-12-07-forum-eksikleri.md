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
