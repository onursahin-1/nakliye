# Nakliye · Mert Güvendik’in yapay zekâ kullanım beyanı

**İş paketi** — UC-04 iş talebi ve eşleşme, UC-05 teslim ve ödeme  
**Katkı sahibi** — Kazım Mert Güvendik  
**Çalışma dönemi** — 10–11 Kasım 2026, 3. sprint  
**Araç** — Anthropic Claude, model Claude Opus 5.5 (Mert’in 7 Aralık tarihli beyanı)  
**Kayıt** — 7 Aralık 2026’da geriye dönük hazırlandı. Dayanaklar Mert’in ekip grubunda paylaşıp Nakliye sohbetine aktarılan açıklaması, Claude’un bu açıklamadan hazırladığı DIR dosyası ve ilgili kod değişiklikleridir.

## Mert’in UC-04 ve UC-05 için teyit ettiği puan

| Boyut | Puan | Mert’in kendi gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 3/5 | “Kapsamı, sırayı ve bağlamı ben verdim; talep süresi ve sınırı gibi bazı kuralları Claude önerdi.” |
| Yönlendirme (I) | 3/5 | “Çok turlu çalıştım, kodun mantığını sorguladım, hataları geri bildirip düzelttirdim, ama alternatif çözümleri karşılaştırmadım.” |
| Kontrol (R) | 4/5 | “Yerelde tüm testler geçti, testler gerçek hataları yakaladı, uygulamayı elle de test ettim, ama kodu satır satır incelemedim.” 14 Aralık 2026: Ebubekir ÇAVDAR'ın bağımsız incelemesiyle 3'ten 4'e (aşağıda, İnceleme bölümü). |

**DIR 28/100 (Bant 2).** 0,8 × 3 × 3 × 4 = 28,8 → 28 (14 Aralık 2026, R 3 → 4; önceki: 0,8 × 3 × 3 × 3 = 21,6 → 21). Bu değerlendirme Mert’in UC-04 ve UC-05 çalışmasını kapsar.

## İşin kapsamı ve sorumluluk

| Tarih | Claude’un katkısı | Mert’in katkısı |
| --- | --- | --- |
| 10 Kasım | Faz 1 ve Faz 2 belgelerinin dersin Faz 2 beklentileriyle karşılaştırılmasında ve Git dallarının incelenmesinde destek verdi. | Belgeleri ve dal durumunu bu amaçla inceledi. UC-04 için çalışma dalı kaydını oluşturdu. |
| 11 Kasım | Mert’in beyanına göre UC-04 ve UC-05’in kodunun büyük kısmını üretti ve ilgili testlerin yazımına katkıda bulundu. | Kullanım senaryolarının sırasını ve kapsamını belirledi. Kodu kendi bilgisayarında çalıştırdı, sunucu ve mobil testlerini yürüttü, hataları Claude’a geri bildirip düzelttirdi ve değişiklikleri GitHub’a yükledi. |

## Discover · Görevin belirlenmesi

Mert’in iki dayanağı, dersin Faz 2 beklentileri ve projenin o günkü dal durumuydu. İş talebinin oluşturulması ve işverenin talebi kabul etmesi UC-04 kapsamında ele alındı. Eşleşen işte teslim adımlarının ve ödemenin yönetilmesi UC-05 kapsamındaydı. Kapsam ile uygulama sırasına Mert karar verdi. *(Ders rehberi A2, A3 ve A8.)*

## Interact · Geliştirme sırasında müdahale

Mert, yerel çalıştırmada ve kalite kontrollerinde görülen sorunları Claude’a geri bildirdi. Beyanında iki örnek verdi: itiraz akışındaki hata ve projenin McCabe sınırı olan 10’u aşan bir metot. İkisinin de düzeltildiğini bildirdi. Commit’te görülebilen ayrı bir düzeltmede UC-02 ilan formu testinin saati sabitlendi. Böylece beklenen tarih testin çalıştırıldığı güne göre değişmiyor. *(Ders rehberi B1 ve B2.)* [Tarih testi değişikliği](https://github.com/onursahin-1/nakliye/commit/67e543152f2ea303d66337205ba7429ba185eca6)

## Review · Testler ve sonuç

Mert, sunucu ve mobil testlerinin kendi bilgisayarında geçtiğini beyan etti. Aşağıdaki örnekler 11 Kasım commit’indeki test kaynaklarından doğrulandı. O günkü yerel çalıştırmanın sonucu Mert’in beyanına dayanıyor.

| Kontrol | 11 Kasım sürümündeki örnek |
| --- | --- |
| Eşleşme tutarlılığı | İki eşzamanlı onayda tek eşleşme oluşması, üçüncü bir kişinin talebi veya işi görüntüleyememesi entegrasyon testinde sınanıyor. [MatchingEndpointsTests.cs](https://github.com/onursahin-1/nakliye/blob/9713efb6603643c1d3266e759667f0f1888d4492/backend/tests/Nakliye.IntegrationTests/MatchingEndpointsTests.cs) |
| Teslim ve ödeme | Normal teslim sonunda şoföre net tutarın ödenmesi, itiraz halinde ödemenin emanette kalması ve teslimi yalnız işverenin onaylayabilmesi ayrı testlerde sınanıyor. [DeliveryServiceTests.cs](https://github.com/onursahin-1/nakliye/blob/9713efb6603643c1d3266e759667f0f1888d4492/backend/tests/Nakliye.UnitTests/Application/DeliveryServiceTests.cs) |
| Mobil iş talebi | Şoförün talebi gönderip geri çekmesi, ret gerekçesini görmesi ve işverenin onayından sonra işi açabilmesi ekran testlerinde yer alıyor. [MatchingScreens.test.tsx](https://github.com/onursahin-1/nakliye/blob/9713efb6603643c1d3266e759667f0f1888d4492/mobile/src/features/matching/__tests__/MatchingScreens.test.tsx) |

**İnceleme ve puan durumu.** Mert’in hataları bulup düzeltme istemesi ve kodu yerelde test etmesi C2–C3 için dayanak sağlıyor. GitHub’da bu pakete özel ayrı bir PR incelemesi veya 11 Kasım çalıştırmasına ait CI sonuç bağlantısı bulunamadı. 11 Kasım tarihli *YZ Kullanım Beyanı — Nakliye, Faz 2–3* taslağında **Paket 8** için D 3, I 3, R 3 ve **DIR 21 (Bant 2)** önerilmiş (s. 1 ve 4). Bu paket UC-04 ve UC-05’e ek olarak UC-12’yi kapsıyor. Sorumlu alanında “Ekip yazacak” ifadesi var. Mert’in 7 Aralık beyanı kendi katkısını UC-04 ve UC-05 için açıklıyor. Mert’in yukarıdaki kişisel puan teyidi bu iki senaryo için geçerlidir.

**12 Aralık ek beyanı (Mert, ekip grubunda).** UC-04 ve UC-05'teki olası bütün akışları iOS'ta Expo Go ile elle denediğini, YZ'nin yazdığı kodu doğrudan kabul etmeyip kontrol ettikten ve hata olmadığını onayladıktan sonra kullandığını söyledi. Paket 3 ve 4'te sonradan bir düzeltme yapılmadı. Bu beyan yazanın kendi kontrolünü güçlendiriyor ama bağımsız bir doğrulama değil; R bu nedenle 3'te kalır. Başka bir üye UC-04/UC-05 testlerini (TC-20 – 35) çalıştırıp ya da kodu inceleyip neyi kontrol ettiğini yazarsa R 4 olur (0,8 × 3 × 3 × 4 = 28,8 → 28).

Aynı PDF’de Mert’in adıyla kayıtlı iki ayrı Faz 2 işi bulunuyor. Kalite kapıları ve CI için Paket 3’te D 4, I 3, R 4 ile DIR 38 (Bant 3), test planı için Paket 4’te D 3, I 3, R 3 ile DIR 21 (Bant 2) önerilmiş (s. 3).

## Depodaki iz

| Tarih | Çalışma dalındaki commit | Ana dal geçmişindeki karşılığı | Değişikliğin içeriği |
| --- | --- | --- | --- |
| 10 Kasım | [c260c57](https://github.com/onursahin-1/nakliye/commit/c260c577834fc7403a3a4e16ec3fde755ca13579) | [608ea8c](https://github.com/onursahin-1/nakliye/commit/608ea8ce375095dd60b37a377b8e442d4ba65a39) | UC-04 çalışma dalının başlangıç kaydı. |
| 11 Kasım | [67e5431](https://github.com/onursahin-1/nakliye/commit/67e543152f2ea303d66337205ba7429ba185eca6) | [a7da94c](https://github.com/onursahin-1/nakliye/commit/a7da94cf2015bf3f4933ce337f000915f946a789) | Commit başlığı mobil UC-04’ü de anıyor. Dosya farkında ilan formu testinin saat sabitlemesi ve hata kaydı bulunuyor. |
| 11 Kasım | [eeedce8](https://github.com/onursahin-1/nakliye/commit/eeedce866885e670ffce357ab0a6b5cd17ceae27) | [9713efb](https://github.com/onursahin-1/nakliye/commit/9713efb6603643c1d3266e759667f0f1888d4492) | 37 dosyada sunucu uçları, iş talebi ve eşleşme servisleri, teslim ve ödeme işlemleri, mobil iş ekranları ve testler yer alıyor. |

İlgili çalışma dalları `feature/UC-04-is-talebi` ve `feature/UC-05-teslim-ve-odeme`. Tablonun iki commit sütunu aynı üç çalışmanın iki dal geçmişindeki karşılıklarını gösterir. Ana dal geçmişindeki uygulama commit’i 23 Kasım’da #16 birleştirildiğinde ana dala ulaştı. [PR #16](https://github.com/onursahin-1/nakliye/pull/16) · [Birleştirme kaydı](https://github.com/onursahin-1/nakliye/commit/9a2306fc630aab08a75bb931f3f6045be8c44e11)

**Belgenin hazırlanması.** Mert’in YZ kullanımı yukarıdaki 10–11 Kasım çalışmasına aittir. Bu sürümde Claude’un 7 Aralık’ta hazırladığı metin Codex ile proje kayıtlarına göre düzenlendi. [Aynı dönemin sprint kaydı](../scrum/sprint-gecmisi.md)

## İnceleme: Ebubekir ÇAVDAR (14 Aralık 2026)

- **İnceleyen:** Ebubekir ÇAVDAR (kodu yazmayan ekip üyesi). Not, Mert aracılığıyla 14 Aralık 2026'da iletildi; Ebubekir bu
  kaydı ekleyen PR'ı onaylarken neyi kontrol ettiğini kendisi teyit eder.
- **Ortam:** Fiziksel Android cihaz (Samsung Galaxy A35), yerel geliştirme ortamı (Docker Compose sunucusu).

**İnceleme notu (Ebubekir'in beyanı):** UC-04 ve UC-05 kapsamındaki uçtan uca iş akışı; şoförün ilana talep göndermesi,
işverenin talebi kabul etmesi, yükleme, yolculuk, teslim fotoğrafı yükleme ve teslim onayıyla ödemenin tamamlanması
adımları üzerinden fiziksel Android cihazda baştan sona denendi. Test raporundaki TC-20 ile TC-35 arasındaki
senaryolardan geçerli eşleşme oluşturma, aynı ilana mükerrer eşleşmenin engellenmesi, durum geçişlerinin sırasıyla
doğrulanması ve teslim onayında çift ödemenin önlenmesi test edildi ve tüm senaryoların beklenen şekilde geçtiği görüldü.
Durum değişikliklerinin ve emanet ödeme kaydının veritabanında tutarlı şekilde güncellendiği, akış boyunca herhangi bir
kırılma veya yetkisiz durum geçişi yaşanmadığı doğrulandı.

**Puana etkisi:** Kodu yazmayan bir üyenin akışı uçtan uca denemesi ve TC-20 – 35'i kontrol etmesi bağımsız doğrulama
sayılır; R 3'ten 4'e çıktı (DIR 21 → 28, Bant 2). Aynı anda gelen iki isteğin (mükerrer eşleşme, çift ödeme) elle
denenmesi zordur; bu iki kuralın ayrıca otomatik testleri vardır (`TwoApprovalsAtTheSameTime_OnlyOneMatchIsCreated`,
`ConcurrentChange_OnConfirm_MovesNoMoney`) ve CI'da her PR'da çalışır.
