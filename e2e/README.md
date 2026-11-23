# Uçtan uca test (TC-50)

Yedi senaryo: şoför ve işveren yolculukları, iki telefon (mesaj, çevrimdışı adım, gecikme), itiraz (yönetici paneli),
panelden başvuru reddi ve onayı, teklif, ilan düzenleme ve iptal. Mobil uygulama ve yönetici paneli web derlemesiyle,
gerçek sunucu, veritabanı ve dosya deposuyla çalışır. CI'da `.github/workflows/e2e.yml` her PR'da koşar (≈ 7 dk).

Yerelde:

```bash
OTP_REQUESTS_PER_MINUTE=1000 docker compose up -d --build db storage api   # depo kökünde; testler aynı IP'den kod ister
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo export --platform web --output-dir dist
cd ../admin && VITE_API_URL=http://localhost:8080 npm run build
cd ../e2e && npm ci && npx playwright install chromium
npx serve -s ../mobile/dist -l 8081 &                    # API CORS'u 8081 ve 5173'e izin verir
npx serve -s ../admin/dist -l 5173 &
npx playwright test                                      # rapor: npx playwright show-report
```

Test düşerse ekrandaki metin ve hatalı istekler günlüğe yazılır (CI artefaktı indirilemese de okunur).
Telefona özgü kısımlar (kamera, anlık bildirim, uçak modu): [`docs/kalite/uctan-uca-testi.md`](../docs/kalite/uctan-uca-testi.md).
