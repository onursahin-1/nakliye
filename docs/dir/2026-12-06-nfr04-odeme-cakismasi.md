# DIR kaydı: NFR-04 ödeme hareketleri ve iş satırı çakışması

> **Geriye dönük kayıt.** Bu iş 6 Aralık 2026'da `main`'e PR'sız gönderildi ve o sırada DIR kaydı eklenmedi
> (Ebubekir'in devir notu, madde 8.6). Bu dosya 7 Aralık'ta commit içeriğinden ve devir notundan yazıldı.
> **YZ aracı ve kullanım biçimi alanlarını Ebubekir doğrulamalı;** doğrulanana kadar "beyan bekliyor" sayılır.

- **Tarih:** 6 Aralık 2026 (commit `d7da500`)
- **YZ aracı:** _[Ebubekir doldurmalı]_. Devir notu "işi devralacak kişinin yapay zekâ asistanı için yazıldı" diyor;
  hangi araçla çalışıldığı yazılmamış.
- **Kullanan:** Ebubekir ÇAVDAR
- **Dal:** `ebubekir` → doğrudan `main` (PR yok, inceleme yok)

## Ne yapıldı?

- **Sorun (NFR-04):** teslim onayı ya da itiraz kararı aynı anda iki kez gelirse para iki kez hareket edebiliyordu.
- `Job` satırına PostgreSQL `xmin` eşzamanlılık belirteci (`JobConfiguration.cs`, migration
  `20261203023853_JobConcurrencyToken`).
- `DeliverySettlement`, `DisputeService`, `MatchService`, `JobService`, `DeadlineSweeper`: önce iş durumu kaydedilir,
  para hareketi aynı veritabanı işleminde ancak sonra yapılır; çakışan ikinci işlem para hareket ettirmeden düşer.
- Talep listesinde araçlar tek sorguda alınıyor (N+1 giderildi).
- Birim testleri (`DeliveryServiceTests`, `DisputeServiceTests`, `MatchingServiceTests`) ve bir entegrasyon testi
  (`MatchingEndpointsTests`).

## Doğrulama

- Devir notuna göre: backend birim testleri 400/400 geçti (7 Aralık, yerelde). **Entegrasyon testleri yerelde
  çalıştırılmadı.**
- CI: `main` üzerindeki ilk çalışmalar mobil K8 adımında kırıldı (ilgisiz); backend işi yeşildi. PR #26 sonrası `main`
  (`e5b51b9`) bütünüyle yeşil, entegrasyon testleri CI'da bu commit'i de kapsıyor.
- **İnceleyen:** [ ] _(kod `main`'e PR'sız girdiği için kimse incelemedi; bu kayıtla birlikte sonradan incelenmeli)_
