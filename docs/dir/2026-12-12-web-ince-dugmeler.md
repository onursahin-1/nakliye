# DIR kaydı: Web derlemesinde ince ikincil düğmeler

- **Tarih:** 12 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `fix/web-ince-dugmeler` (PR #49)

## Ne için kullanıldı?

Onur, uygulamanın web derlemesinde bazı düğmelerin çok ince göründüğünü fark etti. Giriş, ana sayfa, Yük panosu,
Taleplerim, Hesabım ve ilan oluşturma ekranlarında düğmeler normaldi (44–56 px). YZ'den sorunlu ekranı ve nedeni
bulması istendi.

YZ nedeni tek bir ekranda değil, ortak `SecondaryButton` bileşeninde buldu. Stilde `flex: 1` ile `height: 44`
birlikteydi. react-native-web `flex: 1`'i CSS'teki `flex: 1 1 0%` olarak yazıyor. Düğme sütun içindeyken
başlangıç yüksekliği 0 alınıyor ve `height` yok sayılıyor, bu yüzden düğme yazı yüksekliğine (19 px) iniyordu.
Yan yana dizilen düğmelerde (Belgelerim) kural genişliği etkilediği için sorun görünmüyordu. Telefonda sorun yoktu.

Etkilenen yerler: iş detayı (Mesajlar, Dönüş yükleri, Gecikme bildir, "Yükleme bitti, fotoğraf ekle",
"Sorun var, itiraz et"), ilan detayı (İlanı iptal et, Vazgeç), pazar ilan detayı (Talebi geri çek, Reddet,
Vazgeç), itiraz ve gecikme formları, adaylar ve dönüş yüklerinin boş durumları.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/ui/components.tsx` | `secondary` stiline `minHeight: 44` ve nedenini açıklayan yorum |
| `mobile/src/ui/__tests__/SecondaryButton.test.tsx` | Gerileme testi: `flex: 1` korunuyor, `minHeight` 44 |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Düzeltme yeri | Ekranlar yerine ortak bileşen | Sorun 10'dan fazla yerde aynı nedenden çıkıyordu |
| `flex: 1` | Korundu, `minHeight: 44` eklendi | `flex: 1` silinirse yan yana düğmelerin (Fotoğraf çek / Dosya seç) genişliği eşit olmuyor; `minHeight` telefondaki görünümü değiştirmiyor |
| Kapsam | Yalnızca hata düzeltmesi | Onur daha sonra yeni bir düğme tasarımına geçmeyi planlıyor; önce/sonra görsel taslağını görüp "şimdilik böyle" dedi |

## Doğrulama

- react-native-web 0.21 ile aynı stil tarayıcıda ölçüldü: düzeltmeden önce sütunda 19 px, satırda 44 px; sonra ikisi de 44 px.
- Mobil: `tsc --noEmit` ve `eslint` temiz; Jest 58 dosya, 364 test geçti.
- NFR-05 dokunma alanı denetimi (TC-59) bu hatayı yakalayamıyordu: kaynak koddaki `height: 44` değerini okuyor, web'deki
  flex davranışını hesaba katmıyor. Web'e özgü bu durum yeni birim testiyle korunuyor.
- **İnceleyen:** Meryem CAN (PR #49)
