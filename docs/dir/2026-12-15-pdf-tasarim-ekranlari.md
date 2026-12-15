# DIR kaydı: Tasarım PDF'indeki yedi mobil ekran ve iki küçük sunucu eki

- **Tarih:** 15 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `claude/project-thread-fhi67s`

## Ne için kullanıldı?

Onur, B3 "koyu bilet" dilinde kendi hazırladığı yedi ekranlık bir PDF verdi: Bildirimler, Yük tercihlerim
("Ne taşırsın?" penceresiyle), Belgelerim, Profil ("İşverenlerin gördüğü"), Mesajlar, Uygun şoförler (işveren) ve
Başvuru ("Belgelerin inceleniyor"). Kodlamaya geçmeden önce her ekranın şimdiki ve yeni hâlini yan yana görmek istedi.
YZ yedi ekranın örnek veriyle ekran görüntüsünü aldı, PDF'le karşılaştıran bir sayfa hazırladı ve tasarımın sunucuda
karşılığı olmayan iki noktasını sordu. Onur iki küçük sunucu ekini seçti, karşılaştırmayı onayladı, sonra ekranlar koda
geçirildi.

| Ekran | Ne değişti |
| --- | --- |
| Bildirimler | Koyu başlık, "N yeni" rozeti, İşlerim / Pazar / Hesap sekmeleri. Aynı işin bildirimleri tek kartta, üstte işin bileti (rota, karşı taraf, sıradaki an ya da ödeme); "Yanıtla" ve "İşe git". Tamamlanan işte yıldızlar doğrudan puanlama ekranını o puanla açar. "Pazardan · sana uyan" şeridi. |
| Yük tercihlerim | Tercihler tek bilette özetlenir (aracım, yük türleri, tehlikeli madde, mesafe, bölgeler). Satıra dokununca alttan pencere açılır; "Uygula · N ilan" ile hemen kaydedilir. Pencere açıkken kaç ilanın uyacağı canlı görünür. |
| Belgelerim | Sorunlu belge (reddedilen, süresi dolan, eksik zorunlu) koyu alanda öne çıkar: yönetici notu, çerçeve, fotoğraf/dosya, tarih, 3 adım, "Onaya gönder". Diğer belgeler bilet kartında: kalan süre çubuğu, ONAYLI / İNCELENİYOR / YÜKLE koçanı. |
| Profil | Büyük ortalama, 5→1 yıldız dağılımı (çubuğa dokununca yorumlar süzülür), iş / üyelik / belge şeridi, şoförde ARACI koçanı, ölçütler. Kendi profilinde "İşverenlerin gördüğü". |
| Mesajlar | Koyu başlıkta karşı taraf ve puanı, işin koyu bileti, sabit ödeme uyarısı, gün ayıraçları, hazır yanıt çipleri, kamera düğmesi. |
| Uygun şoförler | "N gelişme var": talep gönderen şoför buradan onaylanır, gönderilen teklifin kalan süresi halkada. Altta "Boş ve uygun" kartları puana göre; "Teklif gönder" ve "Profil". |
| Başvuru | 2/3 halkası, "Yolculuğun" zaman çizelgesi, "Bu sırada" kutuları (Yük tercihlerin, Bildirimler), açılır "Belge cüzdanım". |

Sunucu ekleri (Onur'un seçimi):

- `GET /users/{id}/profile` cevabındaki puanlara `distribution` (1–5 yıldız sayıları, yorumsuz puanlar dahil).
- `POST /me/preferences/preview`: kaydetmeden, verilen tercihlere uyan açık ilan sayısı (açık ilanların hepsi 500'lük sayfalarla taranır; ilk sürümdeki 1.000 ilan sınırı Meryem CAN'ın incelemesi üzerine kaldırıldı, PR #71).

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Önce görsel karşılaştırma | Yedi ekranın şimdiki ve yeni hâli yan yana gösterildi, onaydan sonra kodlandı | Onur'un isteği |
| Puan dağılımı | Sunucudan gelir; eski sunucuda yorumlardan sayılır | Yalnızca yorumlardan saymak yorumsuz puanları kaçırır |
| Önizleme sayısı | Sunucu, pazardaki uygunluk kuralını (`ListingFit`) aynen kullanır | Ekrandaki sayı ile pazarın gösterdiği aynı olsun |
| Tercihleri kaydetme | Pencerede "Uygula" hemen kaydeder; ayrı "Kaydet" düğmesi kalktı | Tasarımdaki akış; eksik tercih varsa kaydetmez, neyin eksik olduğunu yazar |
| Başvuruda "İlanlara göz at" | Konmadı | Sunucu onaylanmamış şoföre pazarı kapatıyor; düğme hata verirdi |
| "Hesap açıldı" tarihi | Gösterilmiyor | Sunucu hesabın açılış tarihini göndermiyor |
| Dokunma hedefleri | Yeni düğmeler 44 px kuralına uyduruldu (NFR-05 testi) | Kalite kapısı |

## Doğrulama

- Mobil: Jest 396/396 (63 dosya; yeni model testleri: bildirim kutusu, belgelerim, mesajlaşma, uygun şoförler,
  tercih özetleri, profil), ESLint ve TypeScript temiz.
- Sunucu: birim testleri 409/409, mimari testleri 4/4; derleme uyarısız. Entegrasyon testleri Docker gerektirdiği için
  bu oturumda çalıştırılmadı; önizleme ucu için entegrasyon testi eklenmedi.
- Web derlemesinde örnek veriyle yedi ekranın ekran görüntüsü alındı ve PDF'le karşılaştırıldı.
- **İnceleyen:** —

## DIR alanları (Paket 23, öneri)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Ekranları Onur kendisi tasarladı (PDF); kapsamı ve sunucu eklerini o seçti. |
| Yönlendirme (I) | 4/5 | Kodlamadan önce karşılaştırma istedi ve onayladı; iki sunucu eki için karar verdi. |
| Kontrol (R) | 3/5 | Testler ve ekran görüntüleri var; PR incelemesi henüz yapılmadı. İnceleme PR'da kayda geçince 4 olur (51). |

**DIR 38/100 (Bant 3).** 0,8 × 4 × 4 × 3 = 38,4 → 38. Puanı paket sahibi Onur onaylar.
