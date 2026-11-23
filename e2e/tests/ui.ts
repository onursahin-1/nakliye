import { expect, type Locator, type Page, test } from '@playwright/test';

import { fixture } from './api';

/** Ekranda gezinme yığınındaki önceki ekranlar DOM'da gizli kalır; yalnızca görünen metin aranır. */
export function shown(locator: Locator): Locator {
  return locator.filter({ visible: true }).first();
}

/** Kamera/galeri/dosya düğmesi web'de dosya penceresi açar; test dosyası seçilir. */
export async function choosePhoto(page: Page, button: Locator, name: string, mimeType = 'image/jpeg', buffer?: Buffer) {
  const chooser = page.waitForEvent('filechooser');
  await button.click();
  await (await chooser).setFiles({ name, mimeType, buffer: buffer ?? fixture(name) });
}

/**
 * Telefonda uygulamayı arka plana atıp geri açmak: önbellek 30 sn taze sayılır, sonra uygulama öne gelince
 * sorgular yenilenir (api/queryClient.ts). Web'de bu, sayfanın gizlenip görünür olmasıdır.
 */
export async function comeBackToTheApp(page: Page) {
  await page.waitForTimeout(31_000);
  await page.evaluate(() => {
    const set = (state: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    set('hidden');
    set('visible');
  });
}

/** Varsayılan arama aralığı dar ise "7 güne uzat" / "Yine de tüm ilanları göster" ile genişletilir. */
export async function widenSearchUntilVisible(page: Page, card: Locator) {
  for (const link of ['7 güne uzat', 'Yine de tüm ilanları göster', 'Uymayanları da göster']) {
    if (await card.first().isVisible({ timeout: 10_000 }).catch(() => false)) return;
    const widen = page.getByRole('button', { name: link });
    if (await widen.isVisible().catch(() => false)) await widen.click();
  }
  await expect(card.first()).toBeVisible();
}

let watched: { page: Page; failures: string[] } | null = null;

/** Sunucunun 4xx/5xx yanıtları ve sayfa hataları toplanır; test düşerse ekranla birlikte günlüğe yazılır. */
export function watchFailures(page: Page) {
  const failures: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failures.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
  watched = { page, failures };
}

/**
 * Test düşerse ekrandaki metin ve hatalı istekler günlüğe yazılır. Her test dosyası en üstte bir kez çağırır:
 * ortak modüldeki bir kanca yalnızca onu ilk yükleyen dosyaya bağlanıyordu.
 */
export function dumpScreenOnFailure() {
  test.afterEach(async ({}, info) => {
    const current = watched;
    watched = null;
    if (!current || info.status === info.expectedStatus) return;
    // CI'da artefakt indirilemiyor; ekrandaki metin ve hatalı istekler günlükten okunur.
    console.log('--- URL:', current.page.url());
    console.log('--- Ekrandaki metin:\n' + (await current.page.innerText('body').catch(() => '(okunamadı)')).slice(0, 3000));
    console.log('--- Hatalı istekler ve sayfa hataları:\n' + current.failures.slice(-20).join('\n'));
  });
}
