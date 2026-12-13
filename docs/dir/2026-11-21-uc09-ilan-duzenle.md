# DIR kaydı: UC-09 ilanı düzenle veya iptal et; UC-04 ekran bağlantıları

- **Tarih:** 21 Kasım 2026
- **Faz / sprint:** Faz 3–4
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Berat Kaan TUNALI (use case sahibi Mobil · İşveren; inceleme bekliyor)
- **Dal:** `feature/UC-09-ilan-duzenle` (`docs/faz-4-mccabe` üzerine)

## Ne için kullanıldı?

- **Backend**
  - `Listing.Revise` ve gerekçeli `Listing.Cancel(reason)`.
  - `ListingService.UpdateAsync` ve `CancelAsync`.
  - Uç noktalar: `PUT /listings/{id}`, `POST /listings/{id}/cancel`.
  - Talepler için iki yeni durum: `superseded` (ilan değişti, şoför yeniden gönderebilir) ve `listingCancelled`.
  - **Migration `ListingRevision`:** `listings.revised_at` ve `listings.cancel_reason` (ikisi de boş olabilir).
    - Çalışma ortamında `dotnet ef` olmadığı için elle yazıldı (migration, Designer ve snapshot).
    - Doğrulaması CI'daki entegrasyon testlerinde (gerçek PostgreSQL, `Migrate`) yapıldı.
- **Mobil**
  - İlan detayında "Düzenle" ve gerekçeli "İlanı iptal et".
  - 3 adımlı düzenleme ekranı (zaman, yük, navlun). Mevcut UC-02 adım bileşenleri yeniden kullanıldı.
  - Şoför tarafında "İlan değişti" ve "İlan iptal edildi" durumları gösteriliyor.
- **Bulunan hata (UC-04'ten kalan)**
  - Şoförün "İşi al" bölümü (`RequestFooter`) ve işverenin talep listesi (`ListingRequests`) yazılmış ve test
    edilmiş, ama hiçbir ekrana bağlanmamıştı.
  - Yük pazarı detayında "İşi al" hâlâ pasifti ve "bir sonraki sürümde açılacak" yazıyordu. İşveren ilanında da
    "Henüz talep yok" yer tutucusu duruyordu.
  - İkisi de bağlandı ve ilgili testler güncellendi. Böylece telefonda uçtan uca UC-04 akışı ilk kez mümkün oldu.

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Neler değişir | Tarihler, yük, navlun. Yükleme ve teslim yeri değişmez | UC-09 adım 3. Yer değişirse mesafe ve uygun şoförler tamamen değişir; iptal edip yeni ilan vermek daha açık |
| Yeniden onay (adım 5) | Bekleyen talepler `superseded` olur; şoför yeni koşulları görüp tek dokunuşla yeniden gönderir | Şoför, kabul etmediği koşullarla eşleşmez |
| İptal gerekçesi | 5–300 karakter, talep etmiş şoförlere gösterilir | 2a |
| Bildirim | Yapılmadı (FR-16). Şoför "Taleplerim"de durumu görür Sonradan FR-16 ile eklendi (PR #15, [kayıt](2026-11-21-fr16-bildirimler.md)). | — |

## Güvenlik ve doğruluk

| Kural | Test |
| --- | --- |
| UC-02 kuralları düzenlemede de geçerli (40 t, geçmiş tarih). Hatada ilan değişmez | `Update_UsesTheSameRulesAsPublishing` |
| 1a: eşleşmiş ilan düzenlenemez ve iptal edilemez (409) | `MatchedListing_CannotBeChangedOrCancelled`, entegrasyon |
| R2: başka işverenin ilanı 404 | `AnotherShippersListing_IsNotFound`, entegrasyon |
| Sınır değer: gerekçe 4/5 ve 300/301 karakter | Birim + mobil model |
| Süresi geçmiş talep "ilan değişti" değil "süresi doldu" olur | `OverdueRequest_IsExpired_NotSuperseded` |
| McCabe ≤ 10 | Yeni durum `footerKind`'ı 11'e çıkardı; ESLint kapısı yakaladı, tabloya çevrildi |

## Doğrulama

- Mobil: 230/230 test (9 yeni test), typecheck ve lint temiz.
- Backend: PR #9 CI ilk çalışmada yeşil. Birim 328/328 (10 yeni test), entegrasyon 71/71 (migration gerçek PostgreSQL üzerinde uygulandı), mimari 4/4.
- Telefonda elle deneme: [ ]
- İnceleyen: [ ]

## DIR alanları

[D, I, R puanlarını ekip doldurmalı.]

## Geriye dönük inceleme (12 Aralık 2026)

Paket 10'un 21–22 Kasım kodu, Onur ŞAHİN tarafından geriye dönük incelendi ([PR #47](https://github.com/onursahin-1/nakliye/pull/47)): H22, H24 ve H25'in testleri düzeltmeyle ve düzeltme kaldırılarak çalıştırıldı (düzeltmeyle geçiyor, düzeltme olmadan kırılıyor); TC-50'nin #21, #22 ve #44 CI koşularında geçtiği kontrol edildi. Bu, paket düzeyinde örneklemeli bir incelemedir; bu kaydın her maddesini tek tek kapsamaz. Paket 10'un R puanı bu incelemeyle 3'ten 4'e çıktı (DIR 38 → 51, Bant 3).
