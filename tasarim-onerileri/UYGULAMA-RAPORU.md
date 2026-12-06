# Yeni tasarımın mobil uygulamaya uygulanması — kısa rapor

Tarih: 5 Aralık 2026 · Dal: `ebubekir` · **Commit atılmadı**: bütün değişiklikler çalışma ağacında duruyor.

Kaynak: gönderilen 3 ekran (sarı ana ekran, koyu harita, "Yük panosu" bilet listesi).

## Neler değişti

**Tema (açık, sarı vurgulu).** `src/ui/theme.ts` baştan yazıldı:
- açık gri zemin `#F2F2EF`, beyaz kartlar, koyu "mürekkep" yüzeyler `#2A2D33`, sarı vurgu `#F0B13B`;
- harita için `night` paleti, büyük köşe yarıçapları, yumuşak gölge;
- eski koyu temadan kalan sabit renkler bütün ekranlarda tema renklerine çevrildi;
- sarı yazı açık zeminde okunmadığı için bağlantılar ve vurgulu metinler koyu sarı `link` rengiyle yazılıyor.

**Alt sekme çubuğu.** Yeni dosya: `features/navigation/TabBar.tsx`.
- Ekranın altında yüzen koyu bir çubuk; seçili sekme sarı daireyle gösteriliyor.
- Şoförün sekmeleri: Ana sayfa · Yük ara · Taleplerim · Hesabım.
- Diğer roller: Ana sayfa · Bildirimler · Hesabım.

**Ana ekran** (`features/home/HomeScreen.tsx`):
- Sarı başlık alanında dalga deseni var. Sırasıyla şunlar gösteriliyor:
  - "Hoş geldin, Ad", bildirim zili ve baş harfli avatar;
  - şoför için "N yeni yük" ve "Haritada gör", işveren için "N ilan yayında";
  - onay bekleyen hesapta yapılacak adım.
- Koyu **aktif iş kartı** (`ActiveJobCard.tsx`): ilerleme çubuğunda kamyon, mesafe, varış saati, emanetteki tutar ya da navlun.
- **"Sana yakın"** listesi:
  - Bugün / Yarın / Hafta sekmeleri;
  - 100 km içindeki ilanlar mini harita küçük resmiyle (`NearCard.tsx`, `RouteThumb.tsx`);
  - liste sonunda "Tümünü gör".

**Hesabım** (yeni sekme, `/hesap`, `AccountScreen.tsx`):
- profil kartı ve hesap durumu;
- Yük tercihlerim, Belgelerim ve Profilim bağlantıları;
- sunucu durumu ve "Çıkış yap" düğmesi.

Bunlar daha önce ana ekrandaydı.

**Yük panosu** (`features/market/MarketScreen.tsx`):
- Başlık: tarih ve "Yük panosu".
- Arama özeti kartı (A/B noktaları, yarıçap, tarih).
- Liste / Harita geçişi ve yatay kayan filtre çipleri.
- İlanlar **bilet kartı** olarak gösteriliyor (`ui/TicketCard.tsx`):
  - BUR → ANK kodları;
  - kesik çizgili koçan, üstünde "ŞOFÖRE ₺… / ₺…/km";
  - "YENİ" rozeti ve "x km yakında" bilgisi.

**Harita görünümü** (`MarketMap.tsx`, `MapCard.tsx`):
- Koyu Google haritası, üstte koyu arama kutusu ve çipler.
- İğnelerde tutar yazıyor. Seçili ilanın güzergahı sarı çizgiyle, 100 km yarıçapı çemberle gösteriliyor.
- Altta seçili ilanın sarı kartı ve sıradaki ilanın ucu duruyor.
- Harita bütün ilanları ekrana sığdıracak şekilde açılıyor.

**Taleplerim** (`MyRequestsScreen.tsx`):
- Üstte "Bu hafta kazanç" ve "Tamamlanan iş" kutuları.
- Talepler üç grupta, hepsi bilet kartıyla: süren işler (koyu), yanıt bekleyenler, geçmiş (soluk).

**Ortak bileşenler.** Düğmeler, giriş alanları, geri düğmesi, başlıklar ve kartlar yeni görünüme çekildi. Yeni ikonlar eklendi. Kaydırınca içerik saat çubuğunun altına girmesin diye `ui/StatusShade.tsx` eklendi.

**Küçük düzeltme.** Ana ekrandaki "Tümünü gör" ve "Haritada gör" Yük panosunu 50 km yerine ana ekranın aramasıyla (100 km, seçili gün) açıyor. Önceden ana ekranda "24 yeni yük" yazarken pano boş görünebiliyordu.

**Diğer.** Bildirim ikonunun rengi yeni sarıyla değiştirildi (`app.json`).

## Testler

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | hatasız |
| `npx expo lint` | hatasız (karmaşıklık ≤ 10 kuralı dahil) |
| `npx jest` | 49 dosya, 315 test geçti |

Testlerde yapılan değişiklikler:
- Ana ekran testleri yeni yapıya göre yeniden yazıldı; Hesabım ve `homeModel` testleri eklendi.
- `searchFromParams` için birim testi eklendi.
- `jest.setup.ts`: safe-area ve `Polyline` mock'ları eklendi.

Uçtan uca (Playwright) testlerin dayandığı metinler korundu: "Hoş geldin", "Yük ara", "Taleplerim", kart etiketleri ve listenin varsayılan görünüm olması. Ancak **e2e testleri bu turda çalıştırılmadı**.

## Emülatörde bakılan ekranlar (Pixel 9, Expo Go)

**Şoför:**
- onay bekleyen ana ekran, aktif ana ekran;
- Yük panosu liste ve harita görünümleri;
- Taleplerim, iş ayrıntısı, Hesabım;
- Yük tercihlerim, Belgelerim, Bildirimler.

**İşveren:** ana ekran (aktif iş kartı ve ilanlarım) ve yeni ilan akışının ilk adımı.

**Giriş:** telefon ve kod ekranları.

Hepsi açık temada düzgün görünüyor; okunmayan renk ya da taşan yazı görmedim.

## Deneme verisi

Yerel API'ye (Docker) bir işveren (Kuzey Lojistik) ve onaylı bir şoför (Mehmet Aydın) eklendi. Beş Bursa çıkışlı ilan, yolda olan bir iş ve bekleyen bir talep oluşturuldu. Betik oturumun geçici klasöründe; repoya eklenmedi.

## Bilerek bırakılanlar / bakılmayanlar

- İşverenin "İlanlarım" kartları hâlâ eski düz kart biçiminde (yeni renklerle). Tasarım görselleri şoför ekranlarıydı; istenirse bunlar da bilet kartına çevrilebilir.
- Uyuşmazlık, puanlama, ilan ayrıntısı ve teslim fotoğrafı ekranları yalnızca renk değişikliğiyle güncellendi; emülatörde tek tek açılmadı.
- iOS'ta denenmedi; harita koyu stili iOS'ta `userInterfaceStyle="dark"` ile sağlanıyor.
- Ekranın sağ üstündeki gri dişli simgesi Expo Go'nun geliştirici menüsü, uygulamanın parçası değil.
- Daha önceki backend düzeltmeleri de commitlenmedi; backend entegrasyon testleri çalıştırılmadı.
