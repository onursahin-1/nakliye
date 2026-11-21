#!/usr/bin/env bash
# TC-11 (NFR-01) için veri: bir işveren, bir onaylı şoför ve yayında 10.000 ilan.
# docker compose ile ayağa kalkmış API'ye (localhost:8080) karşı çalışır; repo kökünden çağrılır:
#   bash tools/perf/seed.sh
# Çıktı: tools/perf/.env.k6 (şoförün erişim belirteci). Gerçek ortamda ÇALIŞTIRMAYIN: geliştirme kodu (devCode) gerekir.
set -euo pipefail

API="${API:-http://localhost:8080}"
LISTINGS="${LISTINGS:-10000}"
psql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-nakliye}" -d nakliye "$@"; }

# OTP → kayıt → erişim belirteci (geliştirme ortamı kodu yanıtta döndürür).
signup() {
  local phone="$1" role="$2" code reg
  code=$(curl -fsS -X POST "$API/auth/otp" -H 'Content-Type: application/json' -d "{\"phone\":\"$phone\"}" | jq -r .devCode)
  reg=$(curl -fsS -X POST "$API/auth/otp/verify" -H 'Content-Type: application/json' -d "{\"phone\":\"$phone\",\"code\":\"$code\"}" | jq -r .registrationToken)
  curl -fsS -X POST "$API/auth/register" -H 'Content-Type: application/json' -d "{\"registrationToken\":\"$reg\",\"role\":\"$role\"}" | jq -r .accessToken
}

DRIVER_TOKEN=$(signup "+905320000101" driver)
signup "+905320000102" shipper > /dev/null

# Belge onayı (UC-08) bu testin konusu değil; hesaplar doğrudan aktif yapılır.
psql -c "UPDATE users SET status = 'Active' WHERE phone IN ('+905320000101', '+905320000102');"

# 10.000 ilan: Türkiye'ye yayılmış yükleme noktaları (enlem 36–42, boylam 26–45), önümüzdeki 7 gün.
# Yaklaşık %5'i Bursa çevresinde (aramanın merkezi), böylece arama boş dönmez.
psql <<SQL
WITH shipper AS (SELECT id FROM users WHERE phone = '+905320000102'),
pts AS (
  SELECT g,
         CASE WHEN g % 20 = 0 THEN 40.2 + (random() - 0.5) * 0.8 ELSE 36 + random() * 6 END AS plat,
         CASE WHEN g % 20 = 0 THEN 28.95 + (random() - 0.5) * 1.0 ELSE 26 + random() * 19 END AS plng,
         36 + random() * 6 AS dlat, 26 + random() * 19 AS dlng,
         now() + (random() * 6 + 0.5) * interval '1 day' AS pfrom
  FROM generate_series(1, $LISTINGS) AS g)
INSERT INTO listings (id, shipper_id, status, created_at,
  pickup_province, pickup_district, pickup_region, pickup_address, pickup_point, pickup_from, pickup_to,
  delivery_province, delivery_district, delivery_region, delivery_address, delivery_point, delivery_from, delivery_to,
  cargo_type, weight_tons, pallet_count, required_trailer, adr_class, freight, distance_km)
SELECT gen_random_uuid(), shipper.id, 'Published', now(),
  'Bursa', 'Nilüfer', 'Marmara', 'Yük testi adresi ' || g,
  ST_SetSRID(ST_MakePoint(plng, plat), 4326)::geography, pfrom, pfrom + interval '4 hours',
  'Ankara', 'Sincan', 'CentralAnatolia', 'Yük testi teslim ' || g,
  ST_SetSRID(ST_MakePoint(dlng, dlat), 4326)::geography, pfrom + interval '1 day', pfrom + interval '1 day 8 hours',
  'DryFood', 18, 33, 'Curtainsider', NULL, 15000 + (g % 50) * 100, 400
FROM pts, shipper;
ANALYZE listings;
SQL

psql -c "SELECT count(*) AS yayindaki_ilan FROM listings WHERE status = 'Published';"
echo "DRIVER_TOKEN=$DRIVER_TOKEN" > tools/perf/.env.k6
