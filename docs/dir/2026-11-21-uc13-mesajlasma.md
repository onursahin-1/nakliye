# DIR kaydı: UC-13 eşleşen tarafla mesajlaş

- **Tarih:** 21 Kasım 2026
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Berat Kaan TUNALI (use case sahibi Proje Yöneticisi; inceleme bekliyor)
- **Dal:** `feature/UC-13-mesaj` (`feature/UC-10-teklif` üzerine)

## Ne için kullanıldı?

- **Backend**
  - `MessageService`:
    - yazışma ve isteğe bağlı fotoğraf
    - okundu bilgisi (adım 5)
    - salt okunur: iptal ya da tamamlandıktan 30 gün sonra (1a)
    - ödeme bilgisi uyarısı (3a)
  - Yönetici, itirazdaki işin yazışmasını görür (UC-14 adım 5).
  - Mesaj tablosu ve alan kuralları zaten vardı; migration yok.
- **Mobil:** iş ekranında "Mesajlar" ve yazışma ekranı. 10 saniyede bir yenileniyor; bildirim (FR-16) gelene kadar
  "anlık iletim" yerine bu kullanılıyor.
- **Yönetici paneli:** itiraz sayfasında tarafların yazışması ve fotoğrafları.

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar |
| --- | --- |
| Anlık iletim (adım 4) | Şimdilik 10 sn aralıkla yenileme. Gerçek zamanlı (SignalR) ve bildirim FR-16 ile |
| 3a ödeme uyarısı | Mesaj engellenmez; gönderene "emanet güvencesi dışında kalır" uyarısı gösterilir. İz: TR + 24 hane IBAN, "iban", "havale", "eft", "elden" |
| Mesaj fotoğrafı | Uygulamada "Fotoğraf eklendi" yazıyor; görüntüleme yönetici panelinde. Mobilde görüntüleme sonraki iş |

## Doğrulama

- Backend: `MessageServiceTests` (13). Entegrasyon: mesaj → okundu → IBAN uyarısı → yabancı 404.
- Mobil: 245/245 (4 yeni test). Panel: 70/70 (1 yeni test).
- McCabe kapısı `ChatScreen`'i 11 olarak yakaladı; mesaj listesi ayrı bileşene ayrıldı.
- CI (PR #12): yeşil. Birim 354, entegrasyon 73. · İnceleyen: [ ]

## Geriye dönük inceleme (12 Aralık 2026)

Paket 10'un 21–22 Kasım kodu, Onur ŞAHİN tarafından geriye dönük incelendi ([PR #47](https://github.com/onursahin-1/nakliye/pull/47)): H22, H24 ve H25'in testleri düzeltmeyle ve düzeltme kaldırılarak çalıştırıldı (düzeltmeyle geçiyor, düzeltme olmadan kırılıyor); TC-50'nin #21, #22 ve #44 CI koşularında geçtiği kontrol edildi. Bu, paket düzeyinde örneklemeli bir incelemedir; bu kaydın her maddesini tek tek kapsamaz. Paket 10'un R puanı bu incelemeyle 3'ten 4'e çıktı (DIR 38 → 51, Bant 3).
