# Yük testi (TC-11, NFR-01)

Hedef: 10.000 yayındaki ilan varken 50 eşzamanlı yük araması; isteklerin %95'i 2 saniyenin altında.

| Dosya | Ne |
| --- | --- |
| `seed.sh` | İşveren + aktif şoför açar, 10.000 ilanı SQL ile yükler, şoförün belirtecini `.env.k6`'ya yazar |
| `search.js` | k6 senaryosu: 50 sanal kullanıcı, 60 saniye; Bursa çevresi ve rastgele noktalar, 25–200 km, dört sıralama |

## CI'da

`.github/workflows/perf.yml`, bu klasör ya da iş akışı değiştiğinde PR'da ve elle (`workflow_dispatch`) çalışır.
k6 eşikleri aşılırsa iş kırmızı olur; özet `k6-summary` çıktısı olarak indirilebilir.

## Yerelde

```bash
cp .env.example .env
docker compose up -d --build db storage api
until curl -fs localhost:8080/health/ready; do sleep 3; done
bash tools/perf/seed.sh
docker run --rm --network host --env-file tools/perf/.env.k6 -v "$PWD/tools/perf:/perf" grafana/k6 run /perf/search.js
```

Veritabanını sıfırlamak için `docker compose down -v`.
