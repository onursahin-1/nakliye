# Nakliye projesinin sprint geçmişi

**22 Ekim–10 Aralık 2026 · 8 Aralık itibarıyla**

Faz 1 planı iki haftalık altı sprint öngörüyordu. Ekip ilerlemeyi perşembeden perşembeye izlediği için aşağıdaki kronoloji haftalık dönemleri kullanır. Henüz süren yedinci hafta 7 Aralık’a kadar gerçekleşen işleri ve Batuhan’ın 9 Aralık kaydını kapsar. Sınır günlerindeki çıktıların günü ayrıca belirtilmiştir.

| Sprint | Dönem | Haftanın belgelenen çıktısı |
| --- | --- | --- |
| 1 | 22–29 Ekim | Proje iskeleti, veri modeli, kayıttan yük aramaya kadar ilk akışlar |
| 2 | 29 Ekim–5 Kasım | Nakliye API’si için 10 riskin değerlendirilmesi; Faz 1 düzeltmeleri, kalite kapıları, şoför ekran taslakları |
| 3 | 5–12 Kasım | Gereksinim belgesi, test planı, işveren ekran taslakları; Faz 2 teslimi; iş talebi ve eşleşme, teslim ve ödeme kodu |
| 4 | 12–19 Kasım | Faz 3’e geçiş: sözlü aktarım notu, gereksinim–uygulama kontrolü, test ve ekran incelemeleri |
| 5 | 19–26 Kasım | Eşleşme sonrası akışlar, testler, hata düzeltmeleri ve demo hazırlığı |
| 6 | 26 Kasım–3 Aralık | Faz 3 demosu, demo sonrası eksik ve manuel test listeleri, tasarım seçenekleri |
| 7 | 3–10 Aralık | Ödeme eşzamanlılığı, yeni mobil arayüz, K8, TC-50 ve teklif kabulü düzeltmesi; Paket 2 NFR irdelemesi, SignalR incelemesi |

## Haftalık kayıtlar

### 1. sprint · İlk çalışan akışlar

Onur Şahin 25–27 Ekim’de proje iskeletini, 15 tabloluk veri modelini ve CI’da test kapsamı ile bağımlılık güvenliği kontrollerini kurdu. Telefonla kayıt ve giriş (UC-07), belge onayı (UC-08), tercihler (UC-01), ilan oluşturma (UC-02) ve güzergâha göre yük arama (UC-03) bu dönemin kod çıktılarıydı. Onur 27 Ekim’de ilk beş PR’ı açtı. Bu çalışmalar için altı DIR kaydı bulunuyor. [Veri modeli](https://github.com/onursahin-1/nakliye/commit/123d8dfd4ca60c3f31fce494028bce4f2e3dac80) · [CI kapıları](https://github.com/onursahin-1/nakliye/commit/d2e15cb01abc63959a17d6fda0e1c63b60aca94d) · [Yük arama](https://github.com/onursahin-1/nakliye/pull/4) · [DIR dizini](https://github.com/onursahin-1/nakliye/blob/88916157505acd64dc44fa12c092a55406e9ff66/docs/dir/README.md)

Meryem’in 28 Ekim tarihli durum raporu, 11 Kasım YZ kullanım beyanında Paket 9 kapsamında kayıtlıdır (s. 5).

### 2. sprint · Güvenlik riskleri ve Faz 2 belgeleri

Berat Kaan Tunalı, kendi beyanına göre bu hafta STRIDE ve OWASP API Top 10 kullanarak 10 risk belirledi. En kritik risk, bir kullanıcının başka bir kullanıcıya ait kayda erişebilmesiydi. Claude’dan destek alarak riskleri ve önlemleri Nakliye’nin kullanıcı rolleri ve API’sine göre seçti. 11 Kasım tarihli YZ kullanım beyanı bu çalışmayı Paket 5 olarak Berat Kaan adına kaydediyor. İlk öneri 3/3/3 ile 21 puandı. Meryem TC-19 atfını kontrol edip yetkisiz erişimi sınayan testi belirledi. İnceleme sonrası 3/3/4 ile DIR skoru 28 (Bant 2). [Paket 5 inceleme eki](../dir/2026-11-11-paket5-risk-inceleme-eki.md) Sprint haftası Kaan’ın 7 Aralık beyanına dayanıyor. *(11 Kasım beyanı, s. 3 ve 26 Kasım durum raporu, s. 3.)*

**Faz 2 sonunda teslim edildiği bilinen diğer işler** aşağıdadır. Durum raporu 25 Ekim–11 Kasım dönemini kapsıyor. 11 Kasım tarihli YZ beyanı Batuhan’ın Paket 1–2, Mert’in Paket 3–4, Onur ve Ebubekir’in Paket 6 üzerindeki katkılarını belgeliyor (s. 2–4). Bu tarih ortak bir üst sınır veriyor. Teslim haftaları ekip üyelerinin 8 Aralık teyidine dayanıyor.

| Sorumlu | Faz 2 teslimindeki çıktı | Tamamlandığı hafta (ekip teyidi, 8 Aralık) |
| --- | --- | --- |
| Batuhan Köksal | Faz 1 belgesini kod iskeletiyle karşılaştırdı, sekiz bulguyu düzeltti ve gereksinimleri kalite faktörlerine göre ayırdı. | Faz 1 düzeltmeleri 29 Ekim–5 Kasım; gereksinim belgesi 5–12 Kasım |
| Kazım Mert Güvendik | Dokuz kalite kapısını tanımladı ve risk tabanlı test planında test seviyeleriyle sorumluları belirledi. | Kalite kapıları 29 Ekim–5 Kasım; test planı 11 Kasım teslimine doğru (5–12 Kasım) |
| Onur Şahin | Şoför ekranlarının taslakları (durum raporundaki 34 ekran taslağının bir kısmı). | Taslaklar 29 Ekim–5 Kasım; ekip geri bildirimleri 5–12 Kasım |
| Ebubekir Çavdar | İşveren ekranlarının taslakları. | Son şekli 5–12 Kasım |

Ekip, durum raporuna göre ekran taslaklarını ilgili ekranlar kodlanmadan önce onayladı.

### 3. sprint · Faz 2 teslimi ve ilk eşleşme

Mert 10 Kasım’da Faz 1 ve Faz 2 belgelerini dersin beklentileriyle karşılaştırıp dalları inceledi. 11 Kasım’da mobil ilan testinin saatini sabitledi. Aynı gün iş talebi, işveren onayı, eşleşme ve teslim sonrası ödemenin kodu ile testlerini kaydetti. Mert kapsamı ve sırayı belirlediğini, Claude’un ürettiği kodu yerelde çalıştırıp hataları geri bildirdiğini beyan etti. Uygulamayı elle de test ettiğini belirtti. UC-04 ve UC-05 için D, I ve R puanlarının her birini 3 olarak teyit etti (DIR 21/100, Bant 2). [Tarih testi](https://github.com/onursahin-1/nakliye/commit/a7da94cf2015bf3f4933ce337f000915f946a789) · [Kod ve testler](https://github.com/onursahin-1/nakliye/commit/9713efb6603643c1d3266e759667f0f1888d4492) · [Mert’in DIR beyanı](../dir/2026-11-10-uc04-uc05-is-talebi-teslim.md)

Meryem Can’ın 11 Kasım durum raporu ve YZ kullanım beyanı taslağı, Faz 2 beyanında Paket 9 olarak kayıtlıdır. Aynı paket 12 Kasım için hazırlanan sözlü aktarım notunu da içerir. *(11 Kasım beyanı, s. 5 ve 26 Kasım durum raporu, s. 1–3.)*

### 4. sprint · Faz 3’e geçiş

11 Kasım tesliminde açık kalan işler arasında eşleşme sonrası akışlar, panelde itiraz yönetimi ve uçtan uca testler vardı. Faz 1 planında bu döneme Faz 2 revizyonu ve mimari kararlar konmuştu. Berat Kaan, 12–19 Kasım’da kod görevi olmadığını bildirdi. İlk Faz 3 PR’larını 21 Kasım’da açtı. Hafta sınırında Meryem’e ait tarihli bir çıktı var. Faz 2 beyanının 9. paketi “12 Kasım konuşma notu”nu Meryem’e bağlıyor (s. 5). Notun hangi gün yazıldığı ve sunumda kimlerin bulunduğu belgede belirtilmiyor. Diğer üyelerin bu haftaki işleri ekip teyidine (8 Aralık) dayanıyor:

- **Meryem Can:** 12 Kasım’daki sözlü aktarım için konuşma notunu hazırladı; Faz 2’de yapılan işleri ve ekibin geldiği noktayı sunumda anlatılabilecek şekilde toparladı.
- **Batuhan Köksal:** Faz 2’den kalan gereksinimleri gözden geçirip hangilerinin uygulamada karşılığı olduğunu kontrol etti.
- **Kazım Mert Güvendik:** İş talebi, eşleşme ve ödeme akışlarının testlerini inceleyip eksik senaryoları belirledi.
- **Onur Şahin:** Yük aramadan iş detayına ve talep ekranına geçişi kontrol etti, taslakla uygulama arasındaki farkları ekibe iletti.
- **Ebubekir Çavdar:** İlan oluşturma ve gelen talepleri görme ekranlarını inceleyip kullanıcı açısından belirsiz kalan noktaları not etti.

*(26 Kasım durum raporu, s. 3–4; Berat Kaan’ın 7 Aralık beyanı; ekip teyidi, 8 Aralık.)* [21 Kasım tarihli ilk Faz 3 PR’ı](https://github.com/onursahin-1/nakliye/pull/6)

### 5. sprint · Akışların tamamlanması, testler ve demo hazırlığı

- **21–23 Kasım.** Berat Kaan puanlama, ilan düzenleme, teklif, dönüş yükü, çevrimdışı teslim, mesajlaşma, itiraz ve profil akışları üzerinde çalıştı. Bildirimleri ve yol mesafesi hesabını ekledi. OWASP ZAP taraması, k6 yük testi, McCabe raporu ve yedi Playwright senaryosu bu dönemde kayda girdi. 23 Kasım’da #16–22 birleştirildi. [Akışlar ve kalite kontrolleri](https://github.com/onursahin-1/nakliye/pull/16) · [Yedi uçtan uca senaryo](https://github.com/onursahin-1/nakliye/pull/21)
- **24–25 Kasım.** Berat Kaan devir notunu ve DIR puan önerilerini incelemeye açtı, yönetici panelinde itiraz geçmişindeki adımların yanlış adlandırılmasını düzeltti (H27). Demo dalına isteğe bağlı ağır çekim video kaydı ekledi. Faz 3 durum raporu toplam 27 hata (H1–H27) ve 14 yeni DIR kaydı bildiriyor. [Devir notu](https://github.com/onursahin-1/nakliye/pull/24) · [H27](https://github.com/onursahin-1/nakliye/pull/25) · [Demo kaydı](https://github.com/onursahin-1/nakliye/commit/0d376d5608551d9e2d36b0fff3340ea67565bd94)

### 6. sprint · Demo ve tasarım seçenekleri

**26 Kasım.** Ekip Faz 3 taslak demosunu sundu. Berat Kaan’ın beyanına göre sunum, demo adımları, video, proje raporu ve DIR güncellemesi 25–26 Kasım’da Claude desteğiyle hazırlandı. Ekip geri bildirimiyle 27 hatanın listesi, DIR tablosunun rehbere uyumu ve telefondaki manuel test listesi gözden geçirildi. Kaan’ın 25–26 Kasım DIR kaydı bunları Faz 3 Paket 12 altında belgeliyor. Claude Opus 5.5 ajan modunda kullanıldı. Ekip, örnek verili demo videosunu etiketledi, H15’i sunuma aldı ve uygulama davranışına ilişkin iki iddiayı kodla karşılaştırarak düzeltti. İlk öneri 3/4/3 ile 28 puandı. Meryem Can, DIR belgesini 28 Kasım’da incelediğini bildirdi. 7 Aralık’taki belge kontrolünde puan hesabı ve H1–H27 kayıtları doğrulandı. Meryem’in H15 örneğini test raporuyla karşılaştırması ve demo başlığındaki örnek veri açıklamasını doğrulaması üzerine puanlar 3/4/4 olarak güncellendi. DIR skoru 38 (Bant 3). [Paket 12 inceleme kaydı](../dir/2026-11-25-faz3-sunum.md) *(25–26 Kasım DIR kaydı, “Doğrulama” ve 26 Kasım durum raporu, s. 4–6.)*

**Devir sırasında açık olan işler.** Durum raporunda Onur ve Mert, #24 ve #25 için inceleyici olarak geçiyor. Raporda ayrıca telefonda 11 maddelik manuel kontrol ve ilk kez kullanan şoförle TC-49 kullanılabilirlik testi planlanmıştı. Bu hafta için inceleme sonucu, cihaz testi tutanağı veya TC-49 süresi belgelenmemiştir. [Devir PR’ı](https://github.com/onursahin-1/nakliye/pull/24) · [Panel düzeltmesi](https://github.com/onursahin-1/nakliye/pull/25)

**Demo sonrası (ekip teyidi, 8 Aralık).**

- **Batuhan Köksal:** Demoda gösterilen akışları gereksinim listesiyle karşılaştırıp eksikleri işaretledi.
- **Kazım Mert Güvendik:** Otomatik testlerin kapsadığı adımlarla telefonda elle denenmesi gereken adımları ayırdı.
- **Onur Şahin:** Demo sonrasında şoför ekranlarında yeniden denenmesi gereken adımları belirledi ve devir notuna yorum verdi.
- **Ebubekir Çavdar:** Ana ekran ve ilan kartı seçeneklerini 14 tasarım önerisini içeren belgede topladı.

**3 Aralık.** Ebubekir’in 14 tasarım önerisini içeren PDF’in oluşturulma tarihi 3 Aralık. Tasarımları ve görselleri içeren commit’in tarihi 6 Aralık. Böylece tasarım çıktısı ile depoya eklenmesi haftalık kayıtta ayrı izlenebilir. [Tasarım PDF’i ve kaynak dosyaları](https://github.com/onursahin-1/nakliye/commit/2f1fe57a63c76761fb128d4c59f0ffcacd8d1fed)

### 7. sprint · Mobil tasarım, ödeme ve bağlantı hataları

- **Ebubekir Çavdar.** NFR-04 kapsamında eşzamanlı isteklerde aynı iş için ödemenin iki kez hareket etmesini önleyen değişikliği 6 Aralık’ta kaydetti. Veritabanı migration’ı 3 Aralık tarihini taşıyor. Mobil tasarım raporu 5 Aralık tarihli. Yeni ana ekran, koyu harita, bilet biçimli ilan kartları ve sekme çubuğu 6 Aralık’ta, logo, Archivo yazı tipi ve panel görünümü 7 Aralık’ta depoya girdi. [Ödeme düzeltmesi](https://github.com/onursahin-1/nakliye/commit/d7da50025eecbf263c79fc11a18ca7457baf72ef) · [Mobil tasarım](https://github.com/onursahin-1/nakliye/commit/cd73467a12b3e4e3536b8cfc60ad1b87361d15cb) · [Logo ve panel](https://github.com/onursahin-1/nakliye/commit/2d9f9bf394e2dcafbed4587ce7b6d0922ac561af)
- **Meryem Can.** 7 Aralık’ta #26, #27 ve #28 ana dala birleşti. İlki K8 denetimindeki `ws` ve `cross-spawn` bağımlılıklarını güncelledi. İkincisi TC-50 seçicilerini yeni arayüze uyarladı. Üçüncüsü teklif kabulünde bağlantı koptuğunda aynı şoförün işlemi güvenle tekrarlamasını sağladı (H28), TC-72’yi rapora işledi ve TC-73/74 kapsamını ekledi. Aynı PR’da kod sahibi ve onaylayan alanları, geriye dönük DIR kayıtları ve Scrum şablonları da eklendi. [K8](https://github.com/onursahin-1/nakliye/pull/26) · [TC-50](https://github.com/onursahin-1/nakliye/pull/27) · [H28 ve süreç kayıtları](https://github.com/onursahin-1/nakliye/pull/28)
- **Batuhan Köksal.** 9 Aralık’ta Faz 2 Paket 2’yi gözden geçirdi: altı NFR iyileştirme önerisini kodla karşılaştırıp karara bağladı, ISO/IEC 25010:2023 adlarını doğruladı, NFR-08’i Esneklik’e taşıdı ve emniyet için NFR-09’u ekledi. Aynı gün Meryem’in SignalR PR’ını inceledi: kodu okudu, backend birim testlerini (403) ve mobil testleri (340) yerelde çalıştırdı, sessiz kopan bağlantının fark edilmemesi riskini bildirdi. Onay, iki telefonla yapılacak testten sonra verilecek. Her iki işte Claude kullanıldı. [NFR irdelemesi](https://github.com/onursahin-1/nakliye/pull/41) · [DIR kaydı](../dir/2026-12-09-paket2-nfr-irdelemesi.md)

## Meryem Can’ın proje boyunca üstlendiği işler

**Faz 1 ve ekip koordinasyonu.** Faz 1’de özellikle Onur’un yürüttüğü çalışmalara aktif olarak katıldım. Proje boyunca Ebubekir’in çalışmalarına da destek verdim. Proje yöneticisi olarak ekip arkadaşlarımın sorularını yanıtladım. Bir işin nasıl ilerleyeceği belirsiz kaldığında, sonraki adımı birlikte netleştirmelerine yardımcı oldum.

**Son aşamadaki katkım.** Projenin son bölümünde Kaan’ın çalışmalarına da destek oldum. Sprint geçmişini hazırlarken Kaan’ın gönderdiği iki belgeyi ilgili çalışmalarla eşleştirdim. 11 Kasım tarihli beyanda Faz 2’deki risk değerlendirmesi, 25–26 Kasım kaydında ise sunum, demo ve rapor hazırlığı yer alıyordu. Böylece bu iki dönemde yapılan işler ve yapay zekâdan nerede destek alındığı raporda ayrı ayrı görülebiliyor. Mert’ten de iş talebi ve teslim süreçlerinde verdiği kararları, yaptığı testleri ve kendi DIR puanının gerekçesini aldım.

**Test incelemesi ve manuel testler.** Projede yazılan testleri inceledim. Bunun yanında uygulamayı kendim kullanarak manuel testler yaptım. Testleri incelerken bir senaryoda hangi davranışın kontrol edildiğine baktım. Manuel testlerde ise kullanıcı adımlarını uygulama üzerinde izleyip ekranda karşıma çıkan sonucu doğrudan gözlemledim. Böylece kalite çalışmalarına hem testleri okuyarak hem de uygulamayı kullanıcı olarak deneyerek katkı verdim.

**Mobil uygulamadaki düzeltmeler.** 7 Aralık’ta yeni ana ekranla birlikte TC-50 uçtan uca testlerinde kullanılan seçicileri güncelledim. Bu seçiciler, testin ekranda hangi öğeyle etkileşime gireceğini belirliyordu. Aynı gün teklif kabulü sırasında yaşanan bağlantı kopmasını ele aldım. Şoförün ilk isteği sunucuya ulaşıp yanıt telefona dönmediğinde, tekrar deneme mevcut işi açacak şekilde düzeltildi. Bu değişikliği ve ilgili testleri PR #28 ile projeye ekledim. Mobil bağımlılık güvenliği denetiminde bildirilen iki paketi de PR #26 kapsamında güncelledim. [Bağımlılık güncellemesi](https://github.com/onursahin-1/nakliye/pull/26) · [TC-50 uyarlaması](https://github.com/onursahin-1/nakliye/pull/27) · [Teklif kabulü ve testler](https://github.com/onursahin-1/nakliye/pull/28)

**Kalite güvencesi ve risk–test eşleştirmesi.** Belgelerde tanımladığımız risklerin hangi testlerle kontrol edildiğini inceledim. Başka bir kullanıcının iş talebine erişmesi riski için belgede TC-19’a atıf yapıldığını gördüm. Test raporuyla karşılaştırınca TC-19’un ilan uygunluğunu ölçtüğünü, yetkisiz erişimin ise ayrı bir entegrasyon testinde sınandığını belirledim ve bu bulguyu risk değerlendirmesine ekledim. Kaan’ın sunumundaki H15 örneğini de test raporuyla karşılaştırarak sunumda anlatılan sorunun projede kaydedilen hatayla örtüştüğünü doğruladım. [Paket 5 inceleme eki](../dir/2026-11-11-paket5-risk-inceleme-eki.md)

**Yapay zekâ kullanımının belgelenmesi.** Ekibin yapay zekâ kullanımını belgelendirirken her iş paketinde üç soruya odaklandım: kapsamı kim belirledi, ekip üyesi Claude’un çıktısına nasıl müdahale etti ve sonucu nasıl kontrol etti? Mert’in iş talebi ve ödeme akışları için verdiği örnekleri bu şekilde kayda geçirdim. Böylece raporda hem çalışan ürünü hem de ekibin o ürüne ulaşırken aldığı kararları anlatabildim.

**Raporlama ve sözlü aktarım.** 28 Ekim ve 11 Kasım durum raporlarında projenin o tarihe kadar geldiği noktayı özetledim. 12 Kasım’daki sözlü aktarım için konuşma notunu hazırladım. Ekibin yapay zekâdan hangi işlerde yararlandığını göstermek üzere ilk kullanım beyanı taslağını Claude desteğiyle derledim. Sprint geçmişini güncellerken de katkıları ekip üyelerinin açıklamaları, tarihli belgeler ve depodaki değişikliklerle eşleştirdim.

*Onur, Ebubekir ve Kaan’la yürütülen çalışmalara katılım, ekip yönlendirmesi ve manuel testlere ilişkin bilgiler Meryem’in kendi beyanına dayanır. Tarihli raporların kaynağı 11 Kasım YZ kullanım beyanındaki Paket 9’dur (s. 5).*

## Fazlar ve açık kayıtlar

14 Ekim’de Faz 1’in kapsamı, rolleri ve kullanım senaryoları belgelendi. Faz 2, 11 Kasım teslimiyle kapandı. Faz 3’ün 26 Kasım demosundan önce Faz 4 testleri ve McCabe ölçümü başladı. Durum raporunda gerçek kullanıcı testi açık işti. 7 Aralık kesitinde Faz 4–5 çalışmaları sürüyordu. *(Faz 1 Çıktıları, böl. 6–7 ve 26 Kasım durum raporu, s. 2–6.)*

Haftalık katılımcı listeleri, kabul edilmiş sprint hedefleri ve retrospektif kararları için tarihli toplantı notları gerekiyor. Ekip taslağı story point kullanılmadığını belirtiyor. 7 Aralık’ta eklenen Scrum dosyaları boş şablonlar. Faz 2 belgelerinin kişi bazında teslim haftası, 4. sprintin kod dışı işleri ve 6. sprintte demo dışındaki katkılar 8 Aralık’ta ekip üyelerince teyit edildi; bunlar için ayrıca tarihli belge yok. Kaan’ın risk değerlendirmesi 11 Kasım taslağında Paket 5, sunum ve demo çalışması ise 25–26 Kasım DIR kaydında Paket 12 olarak belgelendi. Meryem’in ek kontrolleriyle Paket 5 için 28 (Bant 2), Paket 12 için 38 (Bant 3) puan kaydedildi. [Scrum kayıtları](https://github.com/onursahin-1/nakliye/tree/88916157505acd64dc44fa12c092a55406e9ff66/docs/scrum) · [DIR dizini](https://github.com/onursahin-1/nakliye/blob/88916157505acd64dc44fa12c092a55406e9ff66/docs/dir/README.md)

**Kaynaklar.** *Faz 1 Çıktıları — Nakliye Uygulaması* (14 Ekim), *Nakliye — Proje durum raporu: faz faz ne yaptık, kim yaptı* (26 Kasım), 11 Kasım tarihli *YZ Kullanım Beyanı — Nakliye, Faz 2–3* (s. 1–5), Kaan’ın *25–26 Kasım Faz 3 taslak demo sunumu* DIR kaydı, Claude’daki son sprint taslağı, Mert ile Berat Kaan’ın 7 Aralık beyanları, ekip üyelerinin 8 Aralık teyidi ve 7 Aralık tarihli GitHub geçmişi. [İncelenen ana dal sürümü](https://github.com/onursahin-1/nakliye/commit/88916157505acd64dc44fa12c092a55406e9ff66)
