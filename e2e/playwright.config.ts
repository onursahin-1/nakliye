import { defineConfig } from '@playwright/test';

/**
 * TC-50: mobil uygulamanın web derlemesi (http://localhost:8081) + Docker Compose ile gerçek sunucu
 * (http://localhost:8080). CI'da `.github/workflows/e2e.yml` ikisini de ayağa kaldırır.
 * Yerelde: `docker compose up -d`, mobilde `npx expo export --platform web`, `npx serve -s dist -l 8081`.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 240_000,
  expect: { timeout: 20_000 },
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.APP_URL ?? 'http://localhost:8081',
    // Telefon boyutu; Türkçe arayüz ve Bursa Nilüfer'de konum (yük pazarı başlangıcı, UC-03 adım 1).
    viewport: { width: 400, height: 860 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    geolocation: { latitude: 40.215, longitude: 28.94 },
    permissions: ['geolocation'],
    channel: process.env.PW_CHANNEL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
