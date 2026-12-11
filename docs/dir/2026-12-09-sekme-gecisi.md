# DIR kaydı: Sekme geçiş animasyonu

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `fix/sekme-gecisi`

## Ne için kullanıldı?

Onur, telefonda sekme değiştirirken ekranın yeni sayfa açılıyormuş gibi sağdan kaydığını, ana sayfaya dönüşte geri
kaydığını gösteren bir video kaydetti. YZ videoyu kare kare inceledi ve sebebi buldu: sekmeler gerçek bir sekme
yapısında değil, yığında ayrı ekranlar; alt çubuk `push` / `replace` / `dismissTo` ile geçiyor, bu yüzden iOS'un
varsayılan sayfa kayması uygulanıyor.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/features/navigation/TabBar.tsx` | `TAB_SCREEN_OPTIONS` (solma, iOS'ta 200 ms, kenardan kaydırma kapalı) ve `TAB_ROUTES` |
| `mobile/src/app/_layout.tsx` | Sekme ekranlarına bu ayar verildi |
| `mobile/src/features/navigation/__tests__/TabBar.test.ts` | Her sekmenin ayarı aldığını denetler |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Gerçek sekme yapısı (Tabs) | Şimdilik yapılmadı | Beş ekranın taşınması ve çubuğun her ekrandan kaldırılması gerekiyor; istek animasyondu |
| Animasyon | Kısa solma (`fade`) | Sekmeli uygulamalarda ekran yerinde değişir; Android'in sekme geçişine de yakın |
| Kenardan kaydırma | Sekmelerde kapalı | Sekmeler arasında geri gitme yok; önceki sekmeye kayarak dönülmemeli |

## Doğrulama

- Mobil: `tsc --noEmit`, `expo lint` ve 326 Jest testi geçti.
- Geçişin görünümü testle denetlenemez; telefonda (iOS ve Android) elle bakılmalı.
- **İnceleyen:** Meryem CAN (PR #39'u 9 Aralık 2026'da GitHub'da onayladı)
