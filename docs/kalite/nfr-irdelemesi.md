# NFR irdelemesi: ISO/IEC 25010:2023 eşlemesi ve Faz 2 önerilerine kararlar

**9 Aralık 2026 · Batuhan Köksal (Claude desteğiyle, [DIR kaydı](../dir/2026-12-09-paket2-nfr-irdelemesi.md))**

Faz 2 Sözlü Aktarım Raporu (12 Kasım, bölüm 1.3) sekiz fonksiyonel olmayan gereksinimi (NFR) ISO/IEC 25010:2023 ve
McCall modeline bağlamış, altı iyileştirme önerisi çıkarmıştı. 11 Kasım YZ kullanım beyanı bu işi Paket 2 olarak
kaydetti ve DIR 9 (Bant 1) verdi. Gerekçe üç eksikti:

1. Öneriler ekipte karara bağlanmadı (kabul / ret ve gerekçe yok).
2. ISO/IEC 25010:2023 karakteristik adları kaynağından karşılaştırılmadı.
3. FR durumları depoyla karşılaştırılmadı.

Bu belge üç eksiği kapatır. Paket 2'nin 11 Kasım puanı değiştirilmedi; bu gözden geçirme ayrı bir iş olarak kaydedildi.

## 1. Standart adlarının doğrulanması

**Kaynak:** ISO'nun kendi sayfası (iso.org/standard/78176.html) otomatik erişime 403 döndü, okunamadı. Karakteristik
ve alt karakteristik adları ISO 25000 portalının ISO/IEC 25010 sayfasından (iso25000.com) alındı. Bu sayfa ISO'nun
resmî sitesi değil ve hangi baskıyı anlattığını yazmıyor. Ancak listelediği dokuz karakteristik, 2011 baskısında
olmayan "Interaction Capability", "Flexibility" ve "Safety" adlarını içerdiği için 2023 baskısıyla uyumlu.

| Karakteristik (standarttaki adı) | Türkçe | İlgili alt karakteristik | Bağlı gereksinim |
| --- | --- | --- | --- |
| Functional Suitability | Fonksiyonel uygunluk | — | FR-01 – FR-20 |
| Performance Efficiency | Performans verimliliği | — | NFR-01 |
| Compatibility | Uyumluluk | — | — (NFR-08 buradan Esneklik'e taşındı) |
| Interaction Capability | Etkileşim yeteneği | Inclusivity (kapsayıcılık) | NFR-05 |
| Reliability | Güvenilirlik | Recoverability (kurtarılabilirlik) | NFR-04 |
| Security | Güvenlik | — | NFR-02, NFR-03 |
| Maintainability | Bakım yapılabilirlik | — | NFR-06 |
| Flexibility | Esneklik | Adaptability, Installability, Replaceability | NFR-07, NFR-08 |
| Safety | Emniyet | Operational constraint, Risk identification | NFR-09 (yeni) |

**Bulgu:** NFR-08 ("harita, bildirim, ödeme arayüz arkasında") raporda Uyumluluk'a bağlanmıştı. Standartta
değiştirilebilirlik (Replaceability) Esneklik'in alt karakteristiği. NFR-08 Esneklik'e taşındı. Bunun sonucu olarak
Uyumluluk'a bağlı bir NFR kalmadı (bkz. 4. bölüm).

## 2. Önerilere verilen kararlar

Her öneri önce kodla ve testlerle karşılaştırıldı, sonra karara bağlandı.

| # | Öneri (12 Kasım) | Kodda bulunan | Karar | Gereksinime işlenen |
| --- | --- | --- | --- | --- |
| 1 | NFR-02 bir önlem listesi; ölçülebilir hedef eklensin | Erişim token'ı 15 dk (`appsettings.json`, `AccessTokenMinutes`); 3. hatalı kodda numara 10 dk kilitlenir (`AuthService`); her uç için yetki testi (TC-70) | **Kabul** | NFR-02'ye üç ölçüt yazıldı. Hepsi kodda ve testte var |
| 2 | Hata anında kurtarılabilirlik (NFR-04) | Durum değişiklikleri transaction içinde (`ExecuteInTransactionAsync`); ödeme idempotent; depolama hatası testi (`Upload_WhenStorageFails_KeepsPreviousDocumentAndLeavesNoOrphans`); bağlantı kopması testi (TC-74). **Ödeme servisi hatası için test yok** | **Kabul, kısmen karşılanıyor** | NFR-04'e hedef eklendi; durum ◐ |
| 3 | Erişilebilirlik etiketi (NFR-05, kapsayıcılık) | Mobilde 164 yerde `accessibilityLabel` / `accessibilityRole`; testler öğeleri bu etiketle buluyor. **Zorunlu tutan lint kuralı yok** | **Kabul, kısmen karşılanıyor** | NFR-05'e hedef eklendi; NFR-05 zaten ◐ |
| 4 | Emniyet için yeni NFR: ADR'siz şoför ADR'li ilanı göremesin ve talep edemesin | "Tercihlerime uygun" listede görmez; filtre kapalıyken "ADR" gerekçesiyle görür; talep 400 ile reddedilir (`ListingFit`, TC-08). Testin adı (`TC08_DriverWithoutAdr_DoesNotGetAnAdrListing`) yalnızca "görmez"i anlatıyor ama test üçünü de denetliyor: uygun listede yok, tüm listede "ADR" gerekçesiyle var, talep 400 | **Kabul, hedef "talep edemez"** | NFR-09 eklendi. "Göremez" kısmı alınmadı: şoför ilanı gerekçesiyle görüp neden uygun olmadığını anlayabiliyor; emniyet riski talep ve taşımada |
| 5 | NFR-01'in test ortamı yazılsın; başka ekranlara da hedef | k6: 10.000 ilan, 50 eşzamanlı kullanıcı, 60 sn, p95 < 2 sn, GitHub Actions `ubuntu-latest` (`perf.yml`, `tools/perf/search.js`). Yalnızca arama ucu ölçülüyor | **Kabul** | Test ortamı NFR-01'e yazıldı; ilan detayı ve talep onayı hedefi "planlı, ölçülmedi" olarak açık kalanlara |
| 6 | Sunucunun kurulabilirliği (NFR-07) | `docker compose up` ile kurulur; `e2e.yml` ve `perf.yml` her çalışmada bu komutla kuruyor | **Kabul** | NFR-07'ye eklendi; NFR-07 ✗ → ◐ (sunucu kısmı CI'da doğrulanıyor, cihaz testi yok) |
| — | (Doğrulamada çıkan) NFR-08'in sınıflandırması | 1. bölüm | **Esneklik → Değiştirilebilirlik** | NFR-08'in adı güncellendi |

Kararlar [izlenebilirlik tablosuna](izlenebilirlik.md) `tools/metrics/izlenebilirlik.py` üzerinden işlendi.

## 3. FR durumlarının depoyla karşılaştırılması

12 Kasım raporundaki "kodlandı / kısmen / planlı" durumlarının yerini 8 Aralık'ta eklenen izlenebilirlik tablosu aldı:
20 FR'nin her biri test raporundaki en az bir geçen teste bağlı. Bu gözden geçirmede tablo üreticisi yeniden
çalıştırıldı, mevcut belgeyi birebir üretti. FR'lerde değişiklik yok.

Durumlar test raporundan okunuyor. Aynı gün backend entegrasyon testleri yerelde Docker ile çalıştırıldı ve 100/100
geçti; CI'daki sonuçlarla uyumlu.

## 4. Açık kalanlar

- **Ödeme servisi hatası (NFR-04):** Hata enjeksiyon testi yazılmadı.
- **Erişilebilirlik kuralı (NFR-05):** Etiketler kullanılıyor ama bir lint kuralı yeni ekranlarda unutulmasını engellemiyor.
- **Diğer uçların performansı (NFR-01):** İlan detayı ve talep onayı ölçülmedi.
- **Cihaz testi (NFR-07):** Android ve iOS'ta denenmedi.
- **Uyumluluk:** NFR-08 taşındıktan sonra bu karakteristiğe bağlı gereksinim yok. Uygulama dış servislerle (OSRM yol
  mesafesi, Expo anlık bildirim) birlikte çalışıyor. Bunlar için bir hedef (ör. servis yanıt vermezse kuş uçuşu × 1,25
  ile devam, FR-06) gereksinim olarak yazılabilir. Karar ekibe bırakıldı.
- **Hoca görüşü:** 12 Kasım raporu önerilerin "hocamızın görüşünden sonra" işleneceğini söylüyordu. Bu kararlar ekip
  içinde verildi; Faz 4 sunumunda paylaşılacak.
