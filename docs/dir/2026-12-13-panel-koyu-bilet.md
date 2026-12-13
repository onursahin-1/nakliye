# DIR kaydı: Yönetici paneline B3 "koyu bilet" tasarımı

- **Tarih:** 13 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `panel/b3-koyu-bilet`
- **İnceleyen:** Meryem CAN, PR #60

## Ne için kullanıldı?

Mobil uygulamada B3 "koyu bilet" diline geçtikten sonra (PR #53, #55, #58) yönetici paneli eski görünümde kaldı.
Onur, panel için de aynı dilde taslak istedi. YZ tasarım tuvaline yedi masaüstü taslağı çizdi (giriş, başvurular,
başvuru inceleme, kullanıcılar, kullanıcı hesabı, itirazlar, itiraz kararı). Onur taslakları onayladı, ardından
koda geçirildi.

| Dosya | İçerik |
| --- | --- |
| `admin/src/app/Layout.tsx` | Üst çubuk yerine koyu kenar çubuğu: logo, bölümler ve bekleyen sayılar, altta yönetici kartı ve Çıkış |
| `admin/src/ui/PageHero.tsx`, `ui/initials.ts` | Ortak koyu sayfa başlığı (geri düğmesi, baş harf rozeti, sağda rozetler) ve bölmeli bilet şeridi |
| `admin/src/auth/LoginPage.tsx` | İkiye bölünmüş giriş: solda koyu tanıtım ve "Giriş / Oturum" bileti, sağda form |
| `features/review/QueuePage.tsx` | Başvurular bilet satırları; bekleme süresi koçanda, 24 saati geçen sarı "Gecikti"; özet şeridi |
| `features/review/ReviewPage.tsx` | Başlık koyu alanda; karar sayısı ve bekleme küçük bilette; koyu belge görüntüleyici, koyu karar kutusu |
| `features/accounts/UsersPage.tsx`, `UserPage.tsx` | Arama ve süzgeçler koyu başlıkta; hesap özeti şeridi (durum, kayıt, onaylı belge); hesap işlemleri koyu kartta |
| `features/disputes/DisputesPage.tsx`, `DisputePage.tsx` | İtirazlar bilet satırları (navlun koçanda); itiraz sayfası iki sütun, karar koyu kartta, seçenekler alt alta |
| `admin/src/index.css` | Kenar çubuğu, koyu başlık, bilet satırı, koçan ve koyu kart stilleri |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Kapsam | Yalnızca görünüm | Sunucu ve API değişmedi; ekranların metinleri ve düğme adları korundu, böylece birim ve uçtan uca testler aynen geçiyor |
| Tablolar | `<table>` korundu, satırlar bilet gibi çizildi | Ekran okuyucu ve testler satır/sütun yapısına dayanıyor |
| Taslakta olup koda girmeyenler | Kullanıcı sayfasında "Son giriş" ve "Emanette", kuyrukta "Bugün karar", kullanıcı listesinde puan sütunu, kısmi ödemede kaydırıcı | Sunucu bu verileri vermiyor; özet şeridinde bunların yerine "Belge güncelleme", "Belge" ve "Şoför payı" kullanıldı. Kısmi ödeme tutarı yazılarak giriliyor |
| İtiraz listesinde "Emanette" | Açık itirazların navlun toplamı | Para karar verilene kadar emanette; sunucunun verdiği navlundan hesaplanıyor |

## Doğrulama

- Panel: `tsc -b`, ESLint temiz; Vitest 10 dosya, 74 test geçti; `vite build` başarılı.
- Tarayıcıda 1440×900, yerel API ile geliştirme yöneticisi olarak giriş yapıldı; giriş, başvurular (boş ve dolu),
  kullanıcılar ve kullanıcı hesabı gerçek veriyle; başvuru inceleme ve itiraz ekranları örnek veriyle denendi.
  Hiçbir karar gönderilmedi.
- Uçtan uca testlerin (TC-50 panel başvurusu ve itiraz) kullandığı başlık, düğme ve bağlantı adları değişmedi.

## DIR alanları (Paket 20'ye ek, öneri)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Paneli mobil ile aynı dile getirme işini Onur koydu. |
| Yönlendirme (I) | 4/5 | Taslaklar önce görsel olarak gösterildi; koda Onur'un onayından sonra geçildi. |
| Kontrol (R) | 4/5 | Testler ve tarayıcıda deneme; PR'da ekip üyesinin incelemesiyle tamamlanır. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2 → 51. README'deki Paket 20 satırına bu kayıt
eklendi (PR #60).
