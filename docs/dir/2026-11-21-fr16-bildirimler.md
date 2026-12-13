# DIR kaydı: FR-16 bildirimler (uygulama içi kutu + Expo anlık bildirim)

- **Tarih:** 21 Kasım 2026
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Berat Kaan TUNALI (inceleme bekliyor)
- **Dal:** `feature/FR-16-bildirimler` (`test/faz-4-test-plani` üzerine) · PR #15

## Ne için kullanıldı?

- **Tasarım:**
  - Bildirim, onu doğuran iş değişikliğiyle aynı işlemde `notifications` tablosuna yazılıyor.
  - Telefona gönderimi arka planda çalışan bir kuyruk (outbox) yapıyor. Böylece push servisine ulaşılamaması
    eşleşme ya da ödeme işlemini bozmuyor.
  - Sağlayıcı `IPushSender` arayüzünün arkasında (NFR-08). Teknoloji kararındaki Expo Push varsayılan.
- **Backend:**
  - `Notification` ve `PushDevice` (domain)
  - `Notifier`: 16 bildirim türü ve metinleri
  - `NotificationService`: kutu, okundu işareti, token kaydı
  - `PushDispatcher`: kuyruk, yeniden deneme, bayat bildirimi atlama, kayıtsız token'ı silme
  - `ExpoPushSender` ve `PushDispatchWorker`
  - Migration `20261121230000_NotificationInbox`
  - 5 uç
- **Bildirimin bağlandığı olaylar:**
  - UC-02 adım 9: uygun şoförlere yeni ilan. UC-10'un aday kuralı `FittingDrivers` sınıfına taşınıp ortak kullanıldı.
  - UC-04: talep, onay, ret.
  - UC-10: teklif, kabul, ret.
  - UC-09: düzenleme ve iptal.
  - UC-05 ve UC-12: adımlar, ödeme ve 48 saat otomatik onay.
  - UC-06 adım 1: puanlama çağrısı.
  - UC-13: mesaj.
  - UC-14: itiraz açılması, yanıt ve karar.
  - UC-08: başvuru kararı.
- **Mobil:**
  - Bildirimler ekranı ve ana ekranda zil rozeti.
  - `expo-notifications` ile izin ve token kaydı; çıkışta token silinir.
  - Bildirime dokununca ilgili ekran açılır (tür → ekran tablosu).

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Bildirim metni | Telefon, plaka ve mesaj içeriği yazılmaz | Bildirim kilit ekranında görünür (NFR-03) |
| Mesaj bildirimi | Aynı yazışma için okunmamış bildirim varsa yenisi eklenmez; yazışma açılınca okunur | Her mesajda yeni bildirim gelmesin |
| Yeni ilan bildirimi | En fazla 200 uygun şoföre, ilan kaydıyla aynı istekte | Ders projesi ölçeğinde yeterli. Büyük ölçekte arka plan işine taşınmalı |
| Gönderilemeyen bildirim | Sonraki turda yeniden denenir; 1 saatten eskisi telefona gönderilmez, kutuda kalır | Bayat haber ("yük yüklendi") rahatsız eder |
| Aynı telefonda hesap değişimi | Token yeni hesaba taşınır | Önceki hesabın bildirimi bu telefona gitmesin |
| Askıya alma ve silme | Cihaz kayıtları silinir; silmede bildirimler de silinir (KVKK) | — |
| Expo Go | Push atlanır, kutu çalışır | Expo Go uzaktan push'u desteklemiyor; EAS proje kimliği gerekiyor |

## Doğrulama

- **Backend birim testleri:**
  - `NotificationTests` (TC-51 – TC-55).
  - `NotificationServiceTests`: kutu, R2, token, kuyruk (TC-57).
- **Backend entegrasyon testi (TC-56, gerçek PostgreSQL):** ilan → talep → onay → kutu → push kuyruğu, telefon
  numarası yok. Sahiplik testi de var.
- **Mobil:** 264/264 test (15 yeni), lint ve tip denetimi temiz.
- **McCabe:** bildirim modülü en fazla 7. Ölçüm yenilendi.
- [x] CI (PR #15): yeşil. Birim 379, entegrasyon 80, mimari 4, mobil 264, panel 70.
- [ ] Ekip: EAS projesi oluşturulup `app.json`'a `extra.eas.projectId` eklenmeli; geliştirme derlemesinde gerçek
  telefonla denenmeli (`PUSH_PROVIDER=Expo`).
- [ ] İnceleyen.

## Geriye dönük inceleme (12 Aralık 2026)

Paket 10'un 21–22 Kasım kodu, Onur ŞAHİN tarafından geriye dönük incelendi ([PR #47](https://github.com/onursahin-1/nakliye/pull/47)): H22, H24 ve H25'in testleri düzeltmeyle ve düzeltme kaldırılarak çalıştırıldı (düzeltmeyle geçiyor, düzeltme olmadan kırılıyor); TC-50'nin #21, #22 ve #44 CI koşularında geçtiği kontrol edildi. Bu, paket düzeyinde örneklemeli bir incelemedir; bu kaydın her maddesini tek tek kapsamaz. Paket 10'un R puanı bu incelemeyle 3'ten 4'e çıktı (DIR 38 → 51, Bant 3).
