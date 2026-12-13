# DIR kaydı: UC-11 dönüş yükleri; UC-14 şoförün itiraz açması

- **Tarih:** 21 Kasım 2026
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Berat Kaan TUNALI (UC-11 sahibi Mobil · Şoför, UC-14 sahibi Test, Kalite ve DevOps; inceleme bekliyor)
- **Dal:** `feature/UC-11-donus-yuku` (`feature/UC-13-mesaj` üzerine)

## Ne için kullanıldı?

- **UC-11**
  - Sunucu: `GET /jobs/{id}/return-loads`. Şoförün devam eden işinin teslim noktasının 50 km çevresinden çıkan,
    teslimden sonraki 3 gün içinde yüklenecek ve şoföre uyan ilanlar listeleniyor.
  - Sıralama: önce teslim noktasına yakınlık, sonra şoföre geçecek tutar (adım 3). En fazla 10 ilan.
  - UC-03'teki dönüş yükü sorgusu tek yerde toplandı (`ReturnHitsAsync`).
  - Mobil: iş ekranında "Dönüş yükleri" ve liste ekranı. İlana dokununca UC-03 ilan detayı, uzaklık teslim
    noktasına göre (adım 4).
- **UC-14:** Şoför de teslim edilmiş işte itiraz açabiliyor (ör. ödeme anlaşmazlığı). Bu durumda işveren yanıtlıyor
  ve şoför geri çekebiliyor; kurallar zaten tarafsızdı.

## Kararlar

- 2a'daki "bildirim aboneliği" FR-16 (bildirimler) ile gelecek. Şimdilik boş listede yük pazarına yönlendiriliyor.
- Şoför itirazı da yalnızca "teslim edildi" durumunda açılabiliyor (UC-14 ön koşulu).

## Doğrulama

- Backend birim testleri: dönüş yükleri (2 test), şoför itirazı (1 test).
- Mobil: 249/249 (4 yeni test), typecheck ve lint temiz.
- CI (PR #13): yeşil. Birim 357, entegrasyon 73, mimari 4. · İnceleyen: [ ]

## Geriye dönük inceleme (12 Aralık 2026)

Paket 10'un 21–22 Kasım kodu, Onur ŞAHİN tarafından geriye dönük incelendi ([PR #47](https://github.com/onursahin-1/nakliye/pull/47)): H22, H24 ve H25'in testleri düzeltmeyle ve düzeltme kaldırılarak çalıştırıldı (düzeltmeyle geçiyor, düzeltme olmadan kırılıyor); TC-50'nin #21, #22 ve #44 CI koşularında geçtiği kontrol edildi. Bu, paket düzeyinde örneklemeli bir incelemedir; bu kaydın her maddesini tek tek kapsamaz. Paket 10'un R puanı bu incelemeyle 3'ten 4'e çıktı (DIR 38 → 51, Bant 3).
