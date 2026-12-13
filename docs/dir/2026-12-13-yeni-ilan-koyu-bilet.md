# DIR kaydı: Yeni ilan formunda B3 "koyu bilet" tasarımı

- **Tarih:** 12–13 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `mobil/b3-koyu-bilet` (PR #53), `mobil/b3-detay-kabul-hesap` (PR #55), `mobil/b3-sofor` (PR #58)

## Ne için kullanıldı?

Onur, işveren ekranlarının (Yeni ilan, İlan detayı, Hesabım) ana sayfa kadar modern görünmediğini belirtti ve
taslak istedi. YZ önce üç tasarım yönü çizdi: A "Sarı başlık", B "Koyu bilet", C "Sade ve ferah". Onur B'yi seçti
ve iki tur daha geliştirilmesini istedi (B2, B3). B3'ü kabul etti, ama "nereden nereye" ve "ne zaman" adımlarının
daha iyi olmasını istedi. Bu iki adım yeniden çizildi (B3+), Onur onayladı ve YZ tasarımı koda geçirdi.

PR #53 **Yeni ilan** akışını kapsar. **İlan detayı, talep kabulü ve Hesabım** ekranları PR #55'te aynı tasarıma geçirildi.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/features/listings/ListingUi.tsx` | Koyu başlık, adım sayacı, ilerleme çizgileri, form doldukça dolan bilet |
| `mobile/src/features/listings/RouteStep.tsx` | Tek rota kartı, yer değiştirme (⇅), adres satırı, mesafe ve yol süresi şeridi |
| `mobile/src/features/listings/ScheduleStep.tsx` | Yükleme/Teslim sekmesi, 14 günlük gün kartları, hazır saat aralıkları, özel saat, yol planı kartı |
| `mobile/src/features/listings/NewListingScreen.tsx` | Yeni başlığın beş adıma bağlanması; adım değişince sayfanın en üstten açılması |
| `mobile/src/features/listings/__tests__/NewListingScreen.test.tsx` | Testler yeni yapıya göre güncellendi; iki yeni test |

### PR #55: İlan detayı, talep kabulü, Hesabım

- İlan detayı: koyu başlıkta durum rozeti ve "N şoför bu yükü istiyor"; sarı koçanlı ilan bileti; yayın → şoför seçimi →
  yükleme → teslim adımlarını gösteren "Yolculuk" kartı; "İlanı düzenle" ve "İptal et".
- Talepler bilet biçimli kartlarda ("Kabul et", "Reddet"). Kabul alttan açılan bir pencerede; üç madde uygulamanın
  önceki onay metniyle aynı (navlun emanete alınır, ilan diğer şoförlere kapanır, telefonlar açılır).
- Hesabım: koyu başlıkta ad, rol, telefon; hesap durumunun koçanında işverende "N ilan yayında", şoförde "N süren iş".
- Taslakta olup girmeyenler: talep kartında şoför puanı ve pazarlıklı teklif (API talep listesinde puan göndermiyor).
  "Diğer talep sahiplerine bildirilir" maddesi ilk başta doğrulanmadığı için dışarıda kalmıştı; Ebubekir incelemede
  `CloseOtherRequestsAsync`'in diğer talepleri reddedip bildirim gönderdiğini gösterdi, madde PR #58'de dördüncü madde
  olarak eklendi. Aynı incelemedeki not üzerine "Kabul et" düğmesinin ekran okuyucu etiketi de "Onayla"dan "Kabul et"e
  çevrildi (PR #58).
- Doğrulama: Jest 367 testin 366'sı geçti (düşen yük pazarı testi ilgisiz, tek başına geçiyor), ESLint temiz; web'de
  test işveren hesabıyla ilan detayı ve Hesabım denendi. Kabul penceresi yerelde gerçek talep olmadığı için testle doğrulandı.

### PR #58: Şoför ekranları

- Onur işveren ekranlarından sonra şoför tarafının da aynı dile geçmesini istedi. YZ yedi taslak çizdi (Ana sayfa,
  Yük panosu, İlan, Talebin iletildi, Taleplerim, İş, Hesabım); Onur taslağı kabul etti ve koda geçirildi.
- Taslaktaki seçenekler: "Talebin iletildi" penceresi ve durak başına "Yol tarifi" yapıldı; liste koçanlarında kuruş
  gösterilmiyor.
- İlan: koyu başlıkta şoföre geçecek tutar, koçanında kaç koşulun tuttuğu yazan bilet, uygunluk çipleri, işveren kartı,
  altta tutar + "İşi al". İş: beş adımlı ilerleme, üstüne binen "Sıradaki adım", Ara / Mesaj, "Yol tarifi", emanet
  koçanı. Taleplerim ve Yük panosu koyu başlık; Hesabım'da plaka levhalı araç kartı.
- Doğrulama: Jest 371/371, ESLint ve TypeScript temiz; web'de test şoför hesabıyla ana sayfa, iş, Taleplerim, Yük
  panosu, ilan detayı ve Hesabım denendi. "Talebin iletildi" penceresi yerelde aracına uyan ilan olmadığı için testle
  doğrulandı.
- İnceleme üzerine düzeltilenler: "Talebin iletildi" penceresinde tutarın etiketi "ilan fiyatı" yerine "sana geçecek"
  (gösterilen tutar şoföre geçecek pay); kalan süre halkası pencere açıkken yarım dakikada bir yenileniyor.
- **İnceleyen:** Meryem CAN, PR #58.

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Tasarım yönü | B3 "koyu bilet" | Onur üç yön ve üç tur arasından seçti; ana sayfadaki koyu/sarı dil ile aynı aileden |
| Kapsam | Önce yalnızca Yeni ilan | PR küçük kalsın, Expo Go'da ayrı denensin |
| Sunucu | Değişmedi | Yol süresi denetimi (`transitProblem`) zaten vardı; yalnızca görünümü değişti |
| ⇅ düğmesi | Yerleri ve adresleri değiştirir, saatleri yerinde bırakır | Saatler "yükleme" ve "teslim" adımına aittir, yere değil |
| Hazır saat aralıkları | Sabah 08–12, Öğleden sonra 12–17, Gün boyu 08–17, Akşam 17–22 | "Gün boyu" teslimin mevcut varsayılanı olduğu için eklendi; diğerleri YZ önerisi, Onur kabul etti |
| Taslakta olup koda girmeyenler | Arama sonuçlarında uzaklık, "Son kullandıkların" | Sunucu desteği gerektiriyor; sonraki iş |

## Doğrulama

- Mobil: Jest 366 testin 365'i geçti. Düşen `PhotoButton` testi bu PR'ın dokunmadığı bir dosyada; tek başına geçiyor.
  ESLint temiz.
- Web'de (390×844) yerel API ile beş adım elle denendi: Salıpazarı → Boyabat, ⇅, gün ve hazır aralık seçimi, yük,
  navlun ve kontrol. İlan yayınlanmadı.
- Görsel taslaklar Onur'a her turda gösterildi; koda geçiş onun onayından sonra yapıldı.
- **İnceleyen:** Ebubekir ÇAVDAR (UC-02 sahibi, PR #53 ve #55)

## DIR alanları (Paket 20, öneri)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Sorunu ve hedefi Onur koydu (ana sayfa kadar modern); yönü ve iyileştirilecek adımları o seçti. |
| Yönlendirme (I) | 4/5 | Çok turlu: üç yön → B2 → B3 → B3+; her turda Onur neyin değişeceğini söyledi. |
| Kontrol (R) | 4/5 | Görsel taslak her turda Onur'un onayından geçti; testler ve web'de elle deneme; UC-02 sahibinin incelemesi PR'da. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2 → 51. Puanı paket sahibi Onur onaylar; R, Ebubekir'in incelemesi
PR'da kayda geçmezse 3'e iner (38).
