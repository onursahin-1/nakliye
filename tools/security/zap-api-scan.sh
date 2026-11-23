#!/usr/bin/env bash
# Faz 4 güvenlik testi: OWASP ZAP API taraması (pasif + aktif), OpenAPI belgesindeki tüm uçlara, oturum açmış bir
# şoför olarak. docker compose ile ayağa kalkmış API'ye (localhost:8080, Development) karşı çalışır; repo kökünden:
#   bash tools/security/zap-api-scan.sh
# Gerçek ortamda ÇALIŞTIRMAYIN: aktif tarama saldırı istekleri gönderir ve geliştirme kodu (devCode) gerekir.
set -euo pipefail

API="${API:-http://localhost:8080}"
OUT="tools/security/report"
mkdir -p "$OUT" && chmod 777 "$OUT"
psql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-nakliye}" -d nakliye "$@"; }

phone="+90532$(shuf -i 1000000-9999999 -n 1)"
code=$(curl -fsS -X POST "$API/auth/otp" -H 'Content-Type: application/json' -d "{\"phone\":\"$phone\"}" | jq -r .devCode)
reg=$(curl -fsS -X POST "$API/auth/otp/verify" -H 'Content-Type: application/json' -d "{\"phone\":\"$phone\",\"code\":\"$code\"}" | jq -r .registrationToken)
token=$(curl -fsS -X POST "$API/auth/register" -H 'Content-Type: application/json' -d "{\"registrationToken\":\"$reg\",\"role\":\"driver\"}" | jq -r .accessToken)
# Belge onayı (UC-08) bu taramanın konusu değil; hesap doğrudan aktif yapılır.
psql -c "UPDATE users SET status = 'Active' WHERE phone = '$phone';"

# Kurallar: tools/security/zap-rules.tsv (FAIL olan bir kural bulgu verirse iş kırmızı olur).
# Erişim token'ı 15 dakika geçerli; tarama süresi 12 dakikayla sınırlı.
docker run --rm --network host -u root \
  -e ZAP_AUTH_HEADER=Authorization -e ZAP_AUTH_HEADER_VALUE="Bearer $token" -e ZAP_AUTH_HEADER_SITE=localhost \
  -v "$PWD/tools/security:/zap/wrk:rw" \
  ghcr.io/zaproxy/zaproxy:stable zap-api-scan.py \
    -t "$API/openapi/v1.json" -f openapi \
    -c zap-rules.tsv \
    -r report/zap-report.html -J report/zap-report.json -w report/zap-report.md \
    -z "-config scanner.maxScanDurationInMins=12 -config scanner.threadPerHost=4"
