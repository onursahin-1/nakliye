# Uçtan uca test (TC-50)

Şoför mobil uygulamayı (web derlemesi) ekrandan kullanır; işveren ve yönetici adımları API'den atılır. Gerçek
sunucu, veritabanı ve dosya deposuyla çalışır. CI'da `.github/workflows/e2e.yml` her PR'da koşar.

Yerelde:

```bash
docker compose up -d --build db storage api            # depo kökünde
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo export --platform web --output-dir dist
cd ../e2e && npm ci && npx playwright install chromium
npx serve -s ../mobile/dist -l 8081 &                    # API CORS'u 8081'e izin verir
npx playwright test                                      # rapor: npx playwright show-report
```

Test düşerse ekrandaki metin ve hatalı istekler günlüğe yazılır (CI artefaktı indirilemese de okunur).
Telefona özgü kısımlar (kamera, anlık bildirim, uçak modu): [`docs/kalite/uctan-uca-testi.md`](../docs/kalite/uctan-uca-testi.md).
