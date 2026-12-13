# DIR kaydı: Paket 2'nin gözden geçirilmesi (NFR irdelemesi)

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, Claude Code ajan modunda
- **Kullanan:** Batuhan KÖKSAL
- **Dal:** `docs/paket-2-nfr-irdelemesi`

## Ne için kullanıldı?

11 Kasım YZ kullanım beyanında Paket 2 (gereksinimlerin kalite faktörleriyle irdelenmesi) DIR 9 almıştı: öneriler
karara bağlanmamış, standart adları kaynağından doğrulanmamış, FR durumları depoyla karşılaştırılmamıştı. Ekip
9 Aralık'ta bu eksiklerin kapatılmasını Batuhan'a verdi. Paket 2'nin özgün içeriğini Batuhan hazırlamadı; bu kayıt
yalnızca 9 Aralık'taki gözden geçirmeyi kapsar.

| Dosya | Yapılan |
| --- | --- |
| `docs/kalite/nfr-irdelemesi.md` | ISO/IEC 25010:2023 eşlemesi, altı öneriye kararlar ve kanıtları, açık kalanlar |
| `tools/metrics/izlenebilirlik.py` | NFR adları ve durumları kararlara göre güncellendi, NFR-09 (emniyet) eklendi |
| `docs/kalite/izlenebilirlik.md` | Betiğin yeniden ürettiği tablo |

## İş bölümü

| Adım | Claude | Batuhan |
| --- | --- | --- |
| Her önerinin kodda karşılığını bulma | Kodu ve testleri taradı, kanıtları (dosya, test adı) listeledi | — |
| Standart adlarının doğrulanması | ISO sayfasını açmayı denedi (403), ISO 25000 portalından adları aldı | — |
| Kararlar | Her öneri için seçenekleri ve bir öneriyi sundu | Yedi kararın yedisini verdi; hepsinde önerilen seçeneği seçti |
| Belgeye işleme | Belgeyi ve betik değişikliğini yazdı, tabloyu yeniden üretti | — |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Paket 2'nin 11 Kasım puanı | Değiştirilmedi (9) | Gözden geçirme ayrı bir iş; eski puanın üstüne yazmak süreci gizler |
| Öneri 2 ve 3 | "Kısmen karşılanıyor" (◐) | Kodda var ama tam test edilmiyor; tam karşılanıyor yazılmadı |
| Öneri 4 | "Görmez" değil "talep edemez" | Kodun bugünkü davranışı ve testi buna göre; kod değiştirilmedi |
| NFR-07 | ✗ → ◐ | Sunucu kurulumu CI'da doğrulanıyor; cihaz testi hâlâ yok |
| ISO kaynağı | Üçüncü taraf portal kullanıldı, belgede açıkça yazıldı | Resmî sayfa okunamadı; kaynak sınırı saklanmadı |

## Doğrulama

- Tablo üreticisi değişiklikten önce mevcut `izlenebilirlik.md`'yi birebir üretti; değişiklikten sonra fark yalnızca
  NFR satırları, açıklama ve açık kalanlar.
- Kanıt olarak gösterilen her dosya ve test adı depoda arandı ve bulundu (`AuthService` kilit mesajı,
  `AccessTokenMinutes: 15`, `TC08_DriverWithoutAdr_DoesNotGetAnAdrListing`,
  `Upload_WhenStorageFails_KeepsPreviousDocumentAndLeavesNoOrphans`, `perf.yml`, `e2e.yml`).
- Uygulama kodu değişmedi. Aynı gün Docker kurulduktan sonra backend entegrasyon testleri yerelde çalıştırıldı:
  100/100 geçti; kanıt olarak gösterilen TC-08 ve depolama hatası testi bunların içinde.
- **Bağımsız inceleme (Meryem Can, PR #41; karşılaştırmalar Claude desteğiyle yapıldı):** Belgedeki iddiaları depoyla tek tek karşılaştırdı (token süresi, kilit,
  TC-70, TC-74, k6 parametreleri, erişilebilirlik etiketi sayısı, TC-08'in 400 beklemesi), izlenebilirlik tablosunu
  betikle yeniden üretip aynı çıktıyı aldı ve ISO/IEC 25010:2023 eşlemesini doğru buldu. Üç engelleyici olmayan not
  verdi; ikisi PR'da düzeltildi (sprint geçmişi kaydı çıkarıldı, TC-08'in denetimi açıkça yazıldı). PR'ı onayladı.
- Kişisel veri yapay zekâya verilmedi.

## DIR puanı (öz değerlendirme önerisi)

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| D | 3 | Görev ve kapsam (Paket 2'nin üç eksiği, kod değiştirmeme) açıktı; kabul ölçütleri Claude'un planından geldi |
| I | 2 | Kararlar Batuhan'ındı ama tek turda, önerilen seçenekler sorgulanmadan seçildi (B4 eksik) |
| R | 4 | Kanıtlar depoda doğrulandı, kaynak sınırı yazıldı; ekip üyesi bağımsız doğruladı (Claude desteğiyle) ve notları işlendi. Batuhan kanıtları kendisi tekrar etmedi |

**Floor(0,8 × 3 × 2 × 4) = 19 · Bant 2.** İlk öneri R 3 ile 14'tü. Paket 2'nin 11 Kasım puanı (9) değişmedi.

### R = 4 kararı (ekip, 12 Aralık 2026)

İncelemenin Claude desteğiyle yapılması nedeniyle açık bırakılan R, ekipçe **4** olarak kesinleşti. Gerekçe:

| Ölçüt | Kanıt |
| --- | --- |
| İnceleme yazandan bağımsız | Meryem Can belgeyi yazmadı; PR #41'de iddiaları tek tek depoyla karşılaştırıp onayladı |
| Karşılaştırmalar doğrulanabilir olgulara dayanıyor | Token süresi (`AccessTokenMinutes: 15`), kilit mesajı, TC-08'in 400 beklemesi, k6 parametreleri, erişilebilirlik etiketi sayısı; hepsi depoda arama ya da betik çıktısıyla kontrol edildi. YZ yalnızca aramayı hızlandırdı, sonucu repo verdi |
| Tablo yeniden üretildi | `tools/metrics/izlenebilirlik.py` yeniden çalıştırıldı, çıktı belgeyle birebir aynı |
| Bulgular işlendi | Üç engelleyici olmayan notun ikisi birleştirmeden önce düzeltildi |
| Testler çalıştırıldı | Backend entegrasyon testleri yerelde 100/100 geçti (Doğrulama bölümü); kanıt gösterilen TC-08 ve depolama hatası testi bunların içinde |

**Neden 5 değil:** Batuhan kanıtların tamamını kendisi tekrar etmedi; bağımsız inceleme de YZ desteğiyle yapıldı.

- **İnceleyen:** [x] Meryem Can, 9 Aralık 2026 (PR #41 onayı)
