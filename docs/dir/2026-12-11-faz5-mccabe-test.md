# DIR kaydı: Faz 5 için McCabe ölçümünün yenilenmesi, test kategorileri ve DIR inceleyen alanları

- **Tarih:** 11 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `claude/project-thread-ehqyhq`

## Ne için kullanıldı?

Dersin genel proje yönergesinde Faz 4 (iii) "modül bazında McCabe karmaşıklığının hesaplanması ve yorumlanması",
Faz 5 (i) ise "Faz 4 çıktılarının gözden geçirilmesi ve iyileştirilmesi"dir. Faz 4 teslim raporuna McCabe
eklenmemişti; repodaki 21 Kasım ölçümü (Faz 3 döneminde yapılmıştı) (`mccabe-raporu.md`) son koda göre yenilendi. Ayrıca derste "hangi testleri
yapıyorsunuz" sorusuna karşılık test raporundaki testler kalite özelliklerine göre kategorilere ayrıldı.

| Dosya | Yapılan |
| --- | --- |
| `docs/kalite/mccabe-olcum.md` | `tools/metrics/mccabe.py` (lizard 1.26.1) `main` `7026824` üzerinde yeniden çalıştırıldı: 2.402 fonksiyon, 65 modül, 10'u aşan yok |
| `docs/kalite/mccabe-yz-karsilastirma.md` | `tools/metrics/mccabe_yz.py` yeniden çalıştırıldı |
| `docs/kalite/mccabe-raporu.md` | Faz 5 güncellemesi: 21 Kasım ile 11 Aralık karşılaştırması, eşikteki fonksiyonlar, SignalR'da kapının yakaladığı aşım |
| `docs/kalite/test-raporu.md` | Özet tablosu 10 Aralık `main` CI sayılarıyla; yeni Bölüm 1.1: fonksiyonel, fonksiyonel olmayan ve elle testler |
| `docs/kalite/test-raporu.md` (PR #45) | 11 Aralık `main` yük testi sonucu (çalışma 48888893356: 6.664 istek, p95 836 ms, hata %0) eklendi; testi Meryem başlattı |
| `docs/dir/2026-12-09-signalr-anlik-olaylar.md` | Gerçek cihaz testindeki cihazlar Meryem'in beyanıyla eklendi: iPhone 13 (Expo Go) ve MacBook Pro M4 Pro (web) |
| `docs/dir/2026-12-0{7,8,9}-*.md` (12 dosya) | Boş "İnceleyen" alanları, ilgili PR'ı GitHub'da onaylayan kişiyle dolduruldu |

## Kaynaklar ve doğrulama

- Test sayıları CI çalışması [#48422560645](https://github.com/onursahin-1/nakliye/actions/runs/48422560645)
  (10 Aralık 01:39 TSİ, `main`) günlüklerinden: birim 403, mimari 4, entegrasyon 103, Jest 363 (57 dosya), Vitest 74 (10 dosya),
  kapsam satır %91,96 dal %85,29. Playwright 7/7: PR #44'ün e2e çalışması 48830708204 (11 Aralık; ilk sürümde PR #38'in 9 Aralık çalışması yazılmıştı, inceleme notu üzerine değiştirildi). k6: `perf.yml` çalışmaları 45619092672
  (25 Kasım, `main`) ve 48888893356 (11 Aralık, `main` `79d292e`).
- İnceleyen adları ve tarihleri GitHub PR inceleme kayıtlarından (APPROVED) alındı. Onay, inceleyenin neyi
  kontrol ettiğini göstermez; R puanı için inceleyenin kendi notu gerekir.
- Elle testlerde yalnızca kayıtlı olan (SignalR, 9 Aralık) yazıldı; kayda geçmemiş denemeler eklenmedi.
- Yeni test çalıştırılmadı; yalnızca belge ve ölçüm.
- **İnceleyen:** Onur ŞAHİN (PR #44'ü 12 Aralık 2026'da onayladı). Notu: test raporundaki sayıları CI #48422560645
  günlükleriyle karşılaştırdı (birim 403, mimari 4, entegrasyon 103, Jest 363/57 dosya, Vitest 74/10 dosya, kapsam
  %91,96/%85,29); #30, #31, #34 ve #35 için İnceleyen satırlarının GitHub onaylarıyla aynı olduğunu doğruladı;
  paket sabitlemesini ve PR'daki CI, ZAP ve TC-50 çalışmalarını kontrol etti. İki düzeltme istedi: CI çalışmasının
  tarihi Türkiye saatiyle 10 Aralık, Playwright sonucu `main`'den değil bir PR çalışmasından. İkisi de düzeltildi.

## DIR puanı (Paket 19)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 19 · Faz 5 kalite belgeleri** paketinin parçasıdır: McCabe ve test raporu güncellemesi (PR #44), 11 Aralık yük testi sonucu (PR #45).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 5/5 | Faz 5 kapsamını ve kabul ölçütlerini Meryem yazdı: McCabe için sınır ve kapsam, testlerin kategorilere ayrılması, her kategoride sayı ve elle testlerde kişi/cihaz sayısı; DIR puanlarını artırma planı ve ekip üyelerine düşen açık işler. |
| Yönlendirme (I) | 4/5 | Meryem iki düzeltme yaptırdı (21 Kasım ölçümünün Faz 3 dönemi olduğu, SignalR testindeki cihazlar); inceleme sonrası altı değişiklik işlendi. |
| Kontrol (R) | 5/5 | Onur iki PR'da sayıları CI günlükleriyle tek tek karşılaştırdığını yazdı; bulduğu iki tutarsızlık ve dört öneri birleştirmeden önce düzeltildi. Kaan McCabe ölçümünü 12 Aralık'ta main üzerinde (b37f586) ayrı bir ortamda yeniden çalıştırdı ve aynı sonucu aldı (2.402 fonksiyon, 16.802 NLOC, 10'u aşan yok; PR #44 yorumu). Sayılar iki üye tarafından bağımsız olarak doğrulandı. |

**DIR 80/100 (Bant 4).** 0,8 × 5 × 4 × 5 = 80,0; ders rehberine göre aşağı yuvarlanan skor 80'dir.
