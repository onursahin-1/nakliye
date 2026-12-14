# DIR kaydı: NFR-04 ödeme hareketleri ve iş satırı çakışması

> **Geriye dönük kayıt.** Bu iş 6 Aralık 2026'da `main`'e PR'sız gönderildi ve o sırada DIR kaydı eklenmedi
> (Ebubekir'in devir notu, madde 8.6). Bu dosya 7 Aralık'ta commit içeriğinden ve devir notundan yazıldı.
> Araç Ebubekir'in 7 Aralık'taki beyanıyla yazıldı. Kod 15 Aralık'ta Meryem CAN tarafından incelendi (en altta).

- **Tarih:** 6 Aralık 2026 (commit `d7da500`)
- **YZ aracı:** Claude Code (Anthropic), model Claude Opus 5.5 (Ebubekir'in beyanı, 7 Aralık 2026)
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
- **İnceleyen:** [x] Meryem CAN, 15 Aralık 2026 (kod okuma ve CI testleri; aşağıdaki inceleme bölümü)

## İnceleme: Meryem CAN (15 Aralık 2026)

Ebubekir'in isteğiyle sonradan yapıldı (kod `main`'e PR'sız girmişti). Commit `d7da500` farkını ve bugünkü `main`'i
(`f5c7ff5`) Claude (Opus 5.5, Claude Code) karşılaştırdı; Meryem karşılaştırmayı ve bulguları okuyup onayladı. Çakışma iki
isteğin aynı anda gelmesini gerektirdiği için elle denenemez; inceleme kod okumaya ve CI testlerine dayanır.

**Kayıttaki maddeler ve kod:**

| Madde | Kodda | Sonuç |
| --- | --- | --- |
| `Job` satırında `xmin` belirteci | `JobConfiguration.cs`, `IsRowVersion()` | Var |
| Migration `JobConcurrencyToken` | `Up`/`Down` boş; `xmin` PostgreSQL'in sistem kolonu (dosyada açıklanmış) | Var, boş olması doğru |
| Teslim onayı: önce iş kaydı, sonra para (tek işlem) | `DeliverySettlement.ConfirmAsync` | Var |
| İtiraz kararı: önce karar, sonra para (tek işlem) | `DisputeService.SaveDecisionAsync` → `MovePaymentAsync` | Var |
| Eşleşme: şoför kilidi, kayıt, sonra emanet | `MatchService.CompleteMatchAsync`, `LockDriverAsync` (`pg_advisory_xact_lock`) | Var |
| 48 saat otomatik onayı aynı yoldan | `DeadlineSweeper`, `JobService.SettleOverdueAsync` | Var |
| Çakışmada 409 | `UnitOfWork.SaveChangesAsync`: `DbUpdateConcurrencyException` → `Conflict` | Var |
| Talep listesinde N+1 giderildi | `VehicleRepository.ListForDriversAsync` | Var |
| Testler | Birim: `ConcurrentChange_OnConfirm_MovesNoMoney`, `ConcurrentChange_OnAutoConfirm_MovesNoMoney_AndReadingDoesNotFail`, `ConcurrentDecision_MovesNoMoney`, `WhenTheDatabaseRefusesASecondMatch_NoMoneyIsHeld`, `Approve_LocksTheDriver_InsideOneTransaction`, `WhenTheHoldCannotBeRecorded_TheHoldIsRefunded`; entegrasyon: `TwoShippers_ApproveTheSameDriverAtTheSameTime_OnlyOneJobIsCreated`, `TwoConfirmationsAtTheSameTime_ReleaseThePaymentOnce` (TC-67, iki teslim onayı aynı anda) | Var, `main` CI'da geçiyor (407 birim, 106 entegrasyon, 4 mimari) |

"Entegrasyon testleri yerelde çalıştırılmadı" notu artık geçerli değil: entegrasyon testleri 7 Aralık'tan beri her `main`
çalışmasında CI'da gerçek PostgreSQL ile geçiyor. Önceki TC-03, TC-67 ve TC-74 de geçiyor.

**Bulgular (hata değil, not):**

1. Teslim onayı ile itirazın aynı anda gelmesi ve iki yöneticinin aynı anda karar vermesi yalnızca birim testinde (sahte
   veritabanıyla) deneniyor; gerçek veritabanıyla entegrasyon testi yok.
2. Para hareketinden sonraki ikinci kayıt başarısız olursa veritabanı geri alınır, ödeme servisine giden çağrı alınmaz.
   İş satırı ilk kayıtta kilitlendiği için ihtimal çok düşük; ödeme servisi idempotent (H14). Kalıcı risk olarak not edildi.

**Sonuç:** Kayıttaki her değişiklik kodda var, testleri var ve CI'da geçiyor. Kritik hata bulunmadı.

Kodun sahibi Ebubekir ÇAVDAR iki notu kodda kontrol edip katıldı (PR #63 onayı); tablodaki entegrasyon testlerine TC-67
onun önerisiyle eklendi.
