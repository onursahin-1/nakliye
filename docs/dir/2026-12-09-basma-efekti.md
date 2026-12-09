# DIR kaydı: Dokunma (basma) efektleri

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN (inceleme bekliyor)
- **Dal:** `feat/basma-efekti`

## Ne için kullanıldı?

Onur, basma efektlerinin modern bir uygulamaya uygun olmasını istedi. Uygulamadaki 75 dokunulabilir öğeden yalnızca
4 kartta basınca soluklaşma vardı; butonlar, sekmeler, çipler ve geri düğmesi basınca hiç tepki vermiyordu. YZ ortak
bir `Tappable` bileşeni yazdı ve tüm `Pressable` kullanımlarını ona geçirdi.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/ui/Tappable.tsx` | Pressable yerine geçen bileşen: küçülme / solma / yok, seçim titreşimi, "hareketi azalt" desteği |
| 34 ekran ve bileşen dosyası | `Pressable` → `Tappable`; bağlantı ve liste satırları `fade`, pencere dışı alanlar ve tekerlek `none` |
| `mobile/src/test/touchTargets.ts` | NFR-05 dokunma alanı denetimi `Tappable`'ı da tanıyor |
| `mobile/package.json` | `expo-haptics` (SDK 58 sürümü, Expo Go'da hazır) |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Efekt | Buton, kart, çip: basınca %96'ya küçülme (90 ms), bırakınca hafif yaylanma | iOS ve Material 3 uygulamalarındaki his |
| Metin bağlantısı, tam genişlikte satır | Solma (%55) | Küçülmesi tuhaf duruyor |
| Animasyon altyapısı | React Native `Animated`, yerel sürücü | Yeni animasyon kütüphanesi (Reanimated) gerekmedi |
| Titreşim | Yalnızca seçim denetimleri (sekme, radyo, anahtar, onay kutusu) ve alt çubuk | Her basışta titreşim rahatsız eder |
| Hareketi azalt | Açıksa küçülme yerine solma | Erişilebilirlik |
| Eski soluklaşma (3 kart) | Kaldırıldı | Küçülmeyle üst üste binmesin |

## Doğrulama

- Mobil: `tsc --noEmit`, `expo lint` ve 329 Jest testi geçti (yeni: `Tappable` testleri; NFR-05 denetimi yeni bileşende de çalışıyor).
- Animasyonun görünümü ve titreşim testle denetlenemez; telefonda elle bakılmalı.
- **İnceleyen:** [ ]
