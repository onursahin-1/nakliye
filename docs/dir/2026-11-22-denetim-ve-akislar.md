# DIR kaydı: denetimler, askıdaki işveren, dönüş yükü bildirimi ve çevrimdışı kuyruk

- **Tarih:** 22 Kasım 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Berat Kaan TUNALI (inceleme bekliyor)
- **Dal:** `feature/denetim-ve-akislar` (`feature/uc-akis-tamamlama` üzerine) · PR #20

## Ne için kullanıldı?

Kişi "hataları, gereksinimleri bul, yap" dedi. Claude use case belgesini, güvenlik kurallarını ve kapsam raporunu
kodla karşılaştırdı:

| Konu | Önce | Şimdi |
| --- | --- | --- |
| NFR-02: uçların yetkilendirmesi | Her uç tek tek testliydi; yeni uç yetkisiz kalabilirdi | Bütün uçları tarayan test (TC-70); açık liste dışında yetkisiz uç derlemeyi kırar |
| K7: kapsam | Rapor artefaktta; indirilemiyordu | CI günlüğünde sınıf bazında özet (`tools/metrics/coverage_summary.py`) |
| UC-08 ↔ UC-03 (H15) | Askıdaki işverenin ilanı pazarda görünüyordu | Yalnızca aktif işverenin ilanı listelenir ve talep alır |
| UC-11 1a/2a | Dönüş yükü yalnızca ekran açılınca bulunuyordu | Teslim noktasından çıkan yeni ilan o işin şoförüne "dönüş yükü" bildirimi olur; dokununca liste açılır |
| UC-12 4a | Bağlantı yokken adım işaretlenemiyordu | Adım cihazda dokunulan anla bekler, bağlantı gelince sırayla gönderilir |

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Dönüş yükü ölçütü | Teslim noktasına 50 km, teslimden sonraki 3 gün; ekrandaki UC-11 listesiyle aynı | Bildirim ile liste aynı ilanları göstermeli |
| Dönüş yükü ile uygun yük | Aynı ilan için şoföre tek bildirim (dönüş yükü) | Çift bildirim gürültü |
| Hangi adımlar kuyruğa girer | Varış, yükleme, yola çıkış, teslim | Gecikme ve işveren adımları o anki duruma göre karar verir |
| İstemci saatine güven | En fazla 24 saat geriye, son kayıttan önce olamaz; 5 dk ileri "şimdi" sayılır | Geçmiş geriye yazılamaz (R9); saat kayması tolere edilir |
| Süreler | 48 saat onay vb. sunucunun aldığı andan sayılır; olay zamanı yalnızca geçmişe yazılır | İşverenin süresi şoförün bağlantısızlığı yüzünden kısalmaz |
| Kuyruğun yeri | Güvenli depo (adım listesi) + uygulama klasörü (fotoğraf kopyası) | Kamera dosyaları önbellekte silinebilir; ek paket gerekmiyor |
| Sunucu adımı reddederse | O işin bekleyen adımları düşer, neden ekranda gösterilir | Sıradaki adımlar da geçersiz olur; şoför yeniden işaretler |

## Doğrulama

- Birim, entegrasyon (gerçek PostGIS), mobil testler; McCabe ≤ 10, lint, 0 uyarı. Ayrıntı: test raporu TC-68–TC-70, H15.
- Telefonda uçak modunda elle denenmedi; test raporunun "yapılmayanlar" bölümünde.

## Ek: 23 Kasım 2026 — uçtan uca test (TC-50) ve bulduğu hatalar

Kişi `react-native-web` paketinin eklenmesini açıkça onayladı ("tamam kur"). Claude mobilin web derlemesini
çalışır hâle getirdi ve şoförün kayıttan puana yolculuğunu Playwright ile, Docker Compose'daki gerçek sunucuya karşı
her PR'da koşan bir teste çevirdi (`e2e/`, `.github/workflows/e2e.yml`). Test yazılırken bulunan hatalar:

| Hata | Özet | Nasıl bulundu |
| --- | --- | --- |
| H17 | Web derlemesi açılmıyordu (`react-native-web` yoktu) | Derleme denemesi |
| H18 | Web'de bildirim kancası çökertiyor, "Dosya seç" ölü, yükleme `blob:` adresini okuyamıyor | Tarayıcıda açılış ve belge yükleme |
| H19 | Yönetici aramasında "ışık" → "Işık", "sahin" → "Şahin" bulunmuyordu | Türkçe harf işlemleri taraması |
| H20 | `docker compose up` ilk açılışta API'yi çökertebiliyordu (PostGIS başlatma yarışı) | E2E CI'da sunucu açılmadı |
| H21 | "Sincan'e", "14:30'den", "2027'e" gibi yanlış ekler | E2E ekran dökümü |
| H22 | Onaydan hemen sonra "Taleplerim" eski listeyle açılıp şoförü kalkmış ilana götürüyordu | E2E |
| — | İş geçmişinde varış notu ikinci bir "Eşleşti" başlığıyla görünüyordu | E2E ekran dökümü |

Kararlar: işveren ve yönetici adımları API'den (şoför yolculuğuna odak, test süresi ≈ 1,3 dk); oturum web'de
bellekte durduğu için test sayfayı yenilemeden ilerler; yönetici onayından sonra uygulamanın öne gelmesi
(`visibilitychange`) taklit edilir. Kamera, anlık bildirim ve uçak modu telefonda elle denenmeli
([protokol](../kalite/uctan-uca-testi.md)).

## Ek: 23 Kasım 2026 (öğleden sonra) — bütün protokol senaryoları otomatik

Kişi "yapacağımız senaryoların hepsini yap" dedi. Claude elle protokolün A–E adımlarını ve itiraz bölümünü yedi
Playwright senaryosuna çevirdi; iki telefon ve yönetici paneli aynı testte ayrı tarayıcı oturumlarıyla, bağlantısızlık
tarayıcının çevrimdışı kipiyle taklit edildi. Panel CI'da derlenip sunuluyor. Senaryoların bulduğu hatalar:

| Hata | Özet |
| --- | --- |
| H23 | Talep onayı ve teklif kabulünden sonra iş ekranı zamanlamaya bağlı açılmıyordu |
| H24 | Bağlantısızken şoför adımı sonsuza dek yükleniyordu (TanStack Query duraklatması) |
| H25 | Çevrimdışı kaydedilen adımlar hiç gönderilmiyordu (gönderim kilidi açılışta kapalı kalıyordu) — UC-12 4a'yı yazan Claude'un kendi hatası; ilk birim testleri yakalamamıştı |
| H26 | Panelde karar ekranları kullanıcının yeniden gönderdiği belgeyi 30 sn boyunca eski hâliyle gösterebiliyordu |

Ders: dolu kuyrukla başlayan birim testleri, uygulamanın gerçek açılış sırasını (boş kuyrukla ilk gönderim) taklit
etmiyordu. H25 ancak bütün uygulama gerçek sunucuyla birlikte koşunca göründü.

Main'e birleştirme: kişi "şimdi main'e birleştir" seçeneğini onayladı; #17–#20 ileri sarmayla, #16 birleştirme
commit'iyle alındı. Sonraki düzeltmeler (#21, #22) ekip incelemesine bırakıldı.

## Ek: 24 Kasım 2026 — devir notu

Kişi, yapılanların ve devralacak kişinin yapabileceklerinin yazılmasını istedi. Claude
[`docs/DEVIR-NOTU.md`](../DEVIR-NOTU.md) notunu depodaki kod, test raporu, iş akışları ve PR geçmişinden derledi.
Sayılar son CI koşularından alındı; tasarım kararları kodla karşılaştırıldı. Kişi, sonraki adımların öncelik sırasını
ekiple birlikte gözden geçirmeli.

## Ek: 24 Kasım 2026 — commit yazarı düzeltmesi

Claude, 21–23 Kasım commit'lerinde yazar e-postası olarak kişinin gerçek adresi yerine
`kaan@users.noreply.github.com` uydurmuştu. GitHub bu biçimdeki adresi "kaan" kullanıcı adının sahibine bağladığı için
81 commit başka bir kişinin hesabında görünüyordu; kişi bunu GitHub'da fark etti. Kişinin onayıyla `main` ve
`docs/devir-notu` geçmişi `git filter-repo` ile doğru e-postaya çevrildi ve `--force-with-lease` ile gönderildi.
Önce tam yedek (ayna klon) alındı; her commit'in dosya ağacı, tarihi ve mesajı eskisiyle karşılaştırıldı, fark yok.
Ekip commit'lerine dokunulmadı. #23 bu yüzden GitHub tarafından kapatıldı, yerine #24 açıldı.
Ders: commit kimliği tahmin edilmez; kişinin GitHub'da kayıtlı adresi sorulur ya da depodaki mevcut commit'lerden alınır.
