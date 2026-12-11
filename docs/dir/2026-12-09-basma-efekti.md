# DIR kaydı: Dokunma (basma) efektleri ve arayüz animasyonları

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `feat/basma-efekti`

## Ne için kullanıldı?

Onur, basma efektlerinin modern bir uygulamaya uygun olmasını istedi. Uygulamadaki 75 dokunulabilir öğeden yalnızca
4 kartta basınca soluklaşma vardı; butonlar, sekmeler, çipler ve geri düğmesi basınca hiç tepki vermiyordu. YZ ortak
bir `Tappable` bileşeni yazdı ve tüm `Pressable` kullanımlarını ona geçirdi.

Ardından Onur'un isteğiyle bir tasarım tuvalinde ("Nakliye animasyon taslakları") üç basma yönü (A · Sade, B · Canlı,
C · Derinlik) ve altı animasyon taslağı hazırlandı. Onur **B · Canlı** yönünü ve altı animasyonun hepsini seçti; YZ
bunları uygulamaya geçirdi.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/ui/Tappable.tsx` | Pressable yerine geçen bileşen: küçülme / solma / yok, seçim titreşimi, "hareketi azalt" desteği |
| 34 ekran ve bileşen dosyası | `Pressable` → `Tappable`; bağlantı ve liste satırları `fade`, pencere dışı alanlar ve tekerlek `none` |
| `mobile/src/test/touchTargets.ts` | NFR-05 dokunma alanı denetimi `Tappable`'ı da tanıyor |
| `mobile/package.json` | `expo-haptics` ve `expo-linear-gradient` (SDK 58 sürümleri, Expo Go'da hazır) |
| `mobile/src/ui/motion.ts` | Ortak hareket ayarları ve "hareketi azalt" kancası |
| `mobile/src/features/navigation/TabBar.tsx` | Kayan sekme göstergesi (son sekmeden seçilene kayar) |
| `mobile/src/features/market/MarketScreen.tsx` | Liste / Harita seçiminde kayan zemin |
| `mobile/src/ui/Toggle.tsx` | Yaylı anahtar (Tercihlerim, ADR) |
| `mobile/src/ui/Appear.tsx`, `Skeleton.tsx` | Liste kartlarının sırayla belirmesi; yükleniyor iskeleti (Ana sayfa, Yük ara, Taleplerim, Bildirimler, Uygun şoförler) |
| `mobile/src/ui/components.tsx`, `RequestFooter.tsx`, `CandidatesScreen.tsx`, `useMatching.ts` | Gönderme onayı: "İşi al" ve "Teklif gönder" başarılı olunca yeşil daire ve onay işareti |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Efekt | Buton, kart, çip: basınca %92'ye küçülme ve 1 px inme (80 ms), bırakınca belirgin zıplama | Onur taslaklardan "B · Canlı"yı seçti |
| Metin bağlantısı, tam genişlikte satır | Solma (%55) | Küçülmesi tuhaf duruyor |
| Animasyon altyapısı | React Native `Animated`, yerel sürücü | Yeni animasyon kütüphanesi (Reanimated) gerekmedi |
| Titreşim | Yalnızca seçim denetimleri (sekme, radyo, anahtar, onay kutusu) ve alt çubuk | Her basışta titreşim rahatsız eder |
| Hareketi azalt | Açıksa küçülme yerine solma | Erişilebilirlik |
| Eski soluklaşma (3 kart) | Kaldırıldı | Küçülmeyle üst üste binmesin |
| Kayan göstergeler | Son seçimi modül düzeyinde hatırlar | Sekmeler ve Liste/Harita ayrı ekranlarda çizilir; yeni çizim eski yerden başlamalı |
| Yükleniyor | Liste ekranlarında iskelet; ayrıntı ekranlarında dönen ikon kaldı | Liste şekli tahmin edilebilir; ayrıntı sayfalarının şekli değişken |
| Soluk öğede solma (PR #40 incelemesi, Meryem) | Solma öğenin kendi saydamlığıyla çarpılır; küçülme öğenin kendi dönüşümüne eklenir | "Hareketi azalt" açıkken pasif buton, kilitli ADR çipi, pasif arama seçeneği ve soluk bilet tam parlak görünüyordu |
| Gönderme onayı zamanı | Liste yenilenmeden önce başlar, 1,1 sn tutulur | Yenileme bitince bölüm değiştiği için `mutate(…, { onSuccess })` geç kalıyordu |

## Doğrulama

- Mobil: `tsc --noEmit` ve `expo lint` temiz; Jest testleri geçti (yeni: `Tappable` ve animasyon bileşenleri testleri; NFR-05 denetimi yeni bileşende de çalışıyor; UC-04 testi onay animasyonunu da denetliyor).
- Animasyonun görünümü ve titreşim testle denetlenemez; telefonda elle bakılmalı.
- **İnceleyen:** Meryem CAN (PR #40'ı 9 Aralık 2026'da GitHub'da onayladı)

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
