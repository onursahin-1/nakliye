# İzlenebilirlik: gereksinim → use case → test

Bu tablo Faz 1 gereksinimlerini (FR-01–FR-20, NFR-01–NFR-08) ve 9 Aralık'ta eklenen NFR-09'u use case'lere ve
[test raporundaki](test-raporu.md) test durumlarına bağlar. Gereksinim–use case eşlemesi Faz 1 Çıktıları belgesinin
3.1 tablosundan alındı. Test sütunları test raporunun 2. bölümündeki matristen `tools/metrics/izlenebilirlik.py` ile
üretildi. NFR'lerin ISO/IEC 25010:2023 karşılıkları ve Faz 2 iyileştirme önerilerine verilen kararlar:
[NFR irdelemesi](nfr-irdelemesi.md).

- **Doğrudan:** Test raporunda gereksinim ID'siyle anılan TC'ler.
- **Use case üzerinden:** Gereksinimin use case'lerini sınayan diğer TC'ler.
- **Durum:** ✓ otomatik test geçiyor · ◐ kısmen (bir kısmı test ediliyor ya da protokol hazır, uygulanmadı) · ✗ test yok

## Fonksiyonel gereksinimler

| FR | Gereksinim | Öncelik | Use case | Doğrudan | Use case üzerinden | Durum |
| --- | --- | :---: | --- | --- | --- | :---: |
| FR-01 | Telefon + OTP ile kayıt, rol seçimi | M | UC-07 | — | TC-06, TC-18 | ✓ |
| FR-02 | Şoför belgeleri; onaysız iş talep edemez | M | UC-07, UC-08 | — | TC-06, TC-12 – 14, TC-18 | ✓ |
| FR-03 | İşveren firma hesabı; onaysız ilan veremez | M | UC-07, UC-08 | — | TC-06, TC-12 – 14, TC-18 | ✓ |
| FR-04 | Şoför araç, ADR, yük türü, mesafe, bölge tercihleri | M | UC-01 | — | TC-15 | ✓ |
| FR-05 | İlan oluşturma | M | UC-02 | — | TC-16, 17, TC-51, TC-76 | ✓ |
| FR-06 | Güzergah mesafesi ve önerilen fiyat | S | UC-02 | TC-58, TC-76 | TC-16, 17, TC-51 | ✓ |
| FR-07 | Başlangıç/varış, yarıçap, tarih ile arama ve sıralama | M | UC-03 | TC-07 | TC-08, TC-19, TC-72 | ✓ |
| FR-08 | Belge/araçla uyuşmayan ilan gösterilmez, kabul edilemez | M | UC-01, UC-03, UC-04 | TC-08 | TC-01, TC-02, TC-03, TC-07, TC-15, TC-19, TC-20 – 28, TC-52, TC-64, TC-71, TC-72 | ✓ |
| FR-09 | Talep, işveren onayı, ilan kapanır | M | UC-04 | — | TC-01, TC-02, TC-03, TC-08, TC-20 – 28, TC-52, TC-64, TC-71 | ✓ |
| FR-10 | Uygun şoförler ve teklif | S | UC-04, UC-10 | — | TC-01, TC-02, TC-03, TC-08, TC-20 – 28, TC-40, TC-41, TC-52, TC-53, TC-64, TC-71, TC-74 | ✓ |
| FR-11 | Emanet ve teslim sonrası ödeme (simüle) | M | UC-05 | TC-01, TC-29 – 35 | TC-04, 05, TC-54, TC-64, TC-66 | ✓ |
| FR-12 | İtiraz; karar verilene kadar ödeme bekler | S | UC-05, UC-14 | — | TC-04, 05, TC-29 – 35, TC-45, TC-46, TC-47, TC-54, TC-55, TC-64, TC-66, TC-71 | ✓ |
| FR-13 | Karşılıklı puan ve yorum, profilde açık | M | UC-06, UC-15 | — | TC-09, TC-36, TC-37, TC-48, TC-54, TC-61 | ✓ |
| FR-14 | İş başına bir puan, yalnız tamamlanan iş | M | UC-06 | TC-09 | TC-36, TC-37, TC-54, TC-61 | ✓ |
| FR-15 | Dönüş yükü önerisi | C | UC-03, UC-11 | — | TC-07, TC-08, TC-19, TC-42, TC-68, TC-71, TC-72 | ✓ |
| FR-16 | Anlık bildirim (yeni ilan, onay, ödeme) | S | UC-02, UC-04, UC-05 | TC-51, TC-52, TC-53, TC-54, TC-55, TC-56, TC-57, TC-68, TC-75, TC-77 | TC-01, TC-02, TC-03, TC-04, 05, TC-08, TC-16, 17, TC-20 – 28, TC-29 – 35, TC-64, TC-66, TC-71, TC-76 | ✓ |
| FR-17 | Eşleşme öncesi ilan düzenleme/iptal, bildirim | S | UC-09 | TC-77 | TC-38, TC-39 | ✓ |
| FR-18 | İş durumu iki tarafa güncel görünür | S | UC-05, UC-12 | — | TC-04, 05, TC-29 – 35, TC-54, TC-62, TC-64, TC-65, TC-66, TC-69, TC-73 | ✓ |
| FR-19 | Uygulama içi mesajlaşma | C | UC-13 | — | TC-43, TC-44, TC-55, TC-62, TC-71, TC-75 | ✓ |
| FR-20 | Yönetici hesap yönetimi | M | UC-08 | TC-12 – 14 | — | ✓ |

## Fonksiyonel olmayan gereksinimler

| NFR | Gereksinim | Test | Durum |
| --- | --- | --- | :---: |
| NFR-01 | Performans: arama p95 < 2 sn (10.000 ilan, 50 eşzamanlı kullanıcı, CI'da ubuntu-latest) | TC-11 | ✓ |
| NFR-02 | Güvenlik: TLS, OTP + JWT (erişim token'ı 15 dk), 3 hatalı kodda 10 dk kilit, her uçta rol bazlı yetki | TC-60, TC-63, TC-70 | ✓ |
| NFR-03 | KVKK: belgeler şifreli, telefon eşleşmeden önce gizli | TC-10, TC-48, TC-63, TC-75 | ✓ |
| NFR-04 | Güvenilirlik: tek ödeme, tek eşleşme (transaction); hata anında işlem geri alınır, veri kaybolmaz | TC-03, TC-67, TC-74 | ◐ |
| NFR-05 | Etkileşim yeteneği: 3 dk içinde iş bulma; 44 px dokunma hedefi; etkileşimli öğelerde erişilebilirlik etiketi | TC-49, TC-59 | ◐ |
| NFR-06 | Bakım: McCabe ≤ 10, backend kapsam ≥ %70 | CI kapıları: CA1502 ve ESLint `complexity` (McCabe), K7 (kapsam); [McCabe raporu](mccabe-raporu.md) | ✓ |
| NFR-07 | Esneklik: Android 10+ ve iOS 16+; sunucu tek komutla (Docker Compose) kurulur | sunucu kurulumu: `e2e.yml` ve `perf.yml` her çalışmada `docker compose up` ile | ◐ |
| NFR-08 | Esneklik (değiştirilebilirlik): harita, bildirim, ödeme arayüz arkasında | TC-56, TC-58 | ✓ |
| NFR-09 | Emniyet: geçerli ADR belgesi olmayan şoför tehlikeli maddeli ilana talep gönderemez | TC-08 (`TC08_DriverWithoutAdr_DoesNotGetAnAdrListing`; testin adı listeye atıf yapar, asıl denetimi talebin 400 ile reddedilmesi), FR-08 kuralı | ✓ |

## Faz 1 belgesindeki tutarsızlıklar

Faz 1'deki gereksinim tablosu (3.1) ile use case kataloğu (4) birbirini her yerde karşılamıyor. Hangisinin doğru
olduğuna ürün sahibi karar vermeli; bu belge gereksinim tablosunu esas aldı.

| FR | Use case | Tutarsızlık |
| --- | --- | --- |
| FR-08 | UC-04 | Gereksinim tablosunda UC-04 var; UC-04 katalog satırında FR-08 yok |
| FR-15 | UC-03 | Gereksinim tablosunda UC-03 var; UC-03 katalog satırında FR-15 yok |
| FR-16 | UC-02 | Gereksinim tablosunda UC-02 var; UC-02 katalog satırında FR-16 yok |
| FR-16 | UC-04 | Gereksinim tablosunda UC-04 var; UC-04 katalog satırında FR-16 yok |
| FR-16 | UC-05 | Gereksinim tablosunda UC-05 var; UC-05 katalog satırında FR-16 yok |
| FR-18 | UC-05 | Gereksinim tablosunda UC-05 var; UC-05 katalog satırında FR-18 yok |
| — | — | Bölüm 3'ün girişi "19 fonksiyonel gereksinim" diyor, tabloda 20 FR var |

## Açık kalanlar

- **NFR-01:** Yük testi yalnızca arama ucunu ölçüyor. İlan detayı ve talep onayı için yanıt süresi hedefi planlandı,
  ölçülmedi.
- **NFR-04:** Depolama hatası (`Upload_WhenStorageFails_KeepsPreviousDocumentAndLeavesNoOrphans`) ve bağlantı kopması
  (TC-74) test ediliyor. Ödeme servisinin hata verdiği durumu sınayan test yok.
- **NFR-05:** 44 px dokunma hedefi otomatik test ediliyor (TC-59). "İlk kez kullanan şoför 3 dakikada iş bulur" hedefi
  gerçek kullanıcıyla ölçülmedi (TC-49, [protokol](kullanilabilirlik-testi.md)). Erişilebilirlik etiketleri mobilde
  kullanılıyor ama bir lint kuralıyla zorunlu tutulmuyor.
- **NFR-07:** Uygulama Android 10+ ve iOS 16+ cihazlarda denenmedi. Testler web derlemesi ve Jest ile çalışıyor;
  telefonda elle protokol [hazır](uctan-uca-testi.md), sonuç tablosu boş. Sunucunun tek komutla kurulması CI'da her
  uçtan uca ve yük testi çalışmasında doğrulanıyor.
- **TC-50** (uçtan uca, 7 senaryo) bütün çekirdek akışı kapsadığı için tabloda ayrıca yazılmadı.
