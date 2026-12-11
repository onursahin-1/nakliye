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

## DIR puanı (Paket 14)

Bu kayıt, Onur'un 9 Aralık arayüz ve belge düzeltmelerini kapsayan **Paket 14**'ün parçasıdır: belge görüntüleme
(PR #37), sekme geçişi (PR #39), basma efekti ve animasyonlar (PR #40). Puanlar ve gerekçeler Onur'un 12 Aralık 2026
teyididir.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Sorunları telefonda kendim buldum (açılmayan vergi levhası, kayan sekme geçişi) ve yönü ben seçtim: basma efektinde tasarım tuvalindeki üç yönden B · Canlı'yı ve altı animasyonun hepsini. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; Meryem'in PR #40 incelemesinde bulduğu saydamlık sorunu ve çakışma düzeltildi. |
| Kontrol (R) | 4/5 | Testler ve CI geçti; üç PR'ı da Meryem onayladı, #39 ve #40'ta neyi kontrol ettiğini yazarak. Animasyonların görünümü telefonda ayrıca elle denenmedi. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
