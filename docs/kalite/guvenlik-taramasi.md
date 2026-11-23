# Faz 4 · Otomatik güvenlik taraması (OWASP ZAP)

- **Tarih:** 22 Kasım 2026
- **Ölçülen kod:** `feature/moderasyon-ve-fotograflar` dalı (UC-01 – UC-15, FR-06, FR-16)
- **İş akışı:** [`.github/workflows/security.yml`](../../.github/workflows/security.yml) · betik [`tools/security/zap-api-scan.sh`](../../tools/security/zap-api-scan.sh)
- **Son çalışma:** [GitHub Actions #45003831089](https://github.com/onursahin-1/nakliye/actions/runs/45003831089). Rapor (`zap-report.html`) iş çıktılarında.
- **Hazırlayan:** Berat Kaan TUNALI (Claude yardımıyla; DIR kaydı `docs/dir/2026-11-22-moderasyon-fotograf-zap.md`)

## 1. Yöntem

[OWASP ZAP](https://www.zaproxy.org/) API taraması (`zap-api-scan.py`) API'nin OpenAPI belgesini okur, belgedeki her uca istek
üretir ve iki aşamada tarar:

- **Pasif tarama:** Yanıtlarda bilgi sızması, eksik güvenlik başlıkları, önbellek ve çerez sorunları aranır.
- **Aktif tarama:** Her parametreye saldırı denemesi gönderilir: SQL ve komut enjeksiyonu, XSS, dizin geçişi, XXE, sunucu
  tarafı şablon enjeksiyonu ve benzerleri.

| Koşul | Değer |
| --- | --- |
| Hedef | docker compose ile ayağa kalkan API (Development), gerçek PostgreSQL + PostGIS |
| Kimlik | Tarama, onaylı bir şoför hesabının erişim token'ıyla (`Authorization: Bearer …`) yapılır; böylece oturum gerektiren uçlar da taranır |
| Kapsam | OpenAPI belgesindeki tüm uçlar; tarayıcı 699 URL üretti |
| Süre sınırı | Aktif tarama en fazla 12 dakika |
| Ne zaman çalışır | `backend/` değişen her PR'da ve elle |
| Kalite kapısı | Aşağıdaki saldırı sınıfları **FAIL**; diğer tüm kurallar **WARN**. FAIL ya da WARN çıkarsa iş kırmızı olur (`tools/security/zap-rules.tsv`) |

FAIL olarak işaretlenen sınıflar: SQL enjeksiyonu (5 kural), sunucu tarafı kod enjeksiyonu, işletim sistemi komut
enjeksiyonu, dizin geçişi, uzak dosya ekleme, yansıyan ve kalıcı XSS, XXE, sunucu tarafı ekleme.

## 2. Sonuçlar

| Çalışma | Kural | PASS | WARN | FAIL |
| --- | ---: | ---: | ---: | ---: |
| İlk tarama | 120 | 119 | 1 | 0 |
| Düzeltmeden sonra | 120 | **120** | **0** | **0** |

**Bulgu ve düzeltme:**

| Kural | Risk | Bulgu | Düzeltme |
| --- | --- | --- | --- |
| 90004 Cross-Origin-Resource-Policy | Düşük | Başlık `same-site` idi; ZAP `same-origin` bekliyor (Spectre benzeri yan kanal saldırılarına karşı) | `same-origin` yapıldı. Panel görselleri `fetch` + blob URL ile yüklediği için etkilenmedi. Entegrasyon testi başlığı denetliyor |

**Bilgi amaçlı kayıtlar (risk değil):**

| Kayıt | Açıklama |
| --- | --- |
| 878 istemci hatası (4xx) | Tarayıcının bozuk ve yetkisiz denemelerine API'nin 400, 401, 403 ve 404 dönmesi. Beklenen davranış |
| User Agent Fuzzer | Farklı tarayıcı kimlikleri denendi; yanıtlar değişmedi |
| Önbelleklenebilir içerik (1) | OpenAPI belgesi; yalnızca geliştirme ortamında açık |

Daha önce eklenen önlemler taramada doğrulandı:
- Güvenlik başlıkları: `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store` (NFR-02).
- `X-Powered-By` ve sunucu sürümü sızdırılmıyor.
- Hata yanıtlarında yığın izi (stack trace) yok.

## 3. Sınırlılıklar

- **Ortam:** Tarama geliştirme ortamında yapılıyor; canlı ortam ayarları (TLS sertifikası, ters vekil) taranmadı.
  HTTPS yönlendirmesi ve HSTS entegrasyon testinde ayrıca denetleniyor (TC-60).
- **Tek rol:** Tarama şoför olarak yapılıyor. İşveren ve yönetici uçları bu kimlikle 403 ya da 404 döndüğü için o uçların
  iç mantığı aktif taramaya girmiyor.
- **Yetki mantığı:** ZAP başka kullanıcının kaydına erişim (BOLA, R2) gibi iş mantığı açıklarını bulamaz. Bunlar
  entegrasyon testleriyle ayrıca denetleniyor: her uçta yabancı kullanıcı 404, yanlış rol 403.
- **Elle sızma testi yapılmadı.** Bu tarama otomatik ve bilinen saldırı kalıplarıyla sınırlı.
- **Kimlik doğrulama uçları:** OTP uçlarına aktif saldırı, hız sınırı (R7) nedeniyle sınırlı kaldı. Sınır, 429 testleriyle
  ayrıca denetleniyor (TC-06).
