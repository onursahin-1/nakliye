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

/** Uygulama öne gelir (bekleyen çevrimdışı adımlar gönderilir); önbellek tazeliği beklenmez. */
export async function foreground(page: Page) {
  await page.evaluate(() => {
    const set = (state: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    set('hidden');
    set('visible');
  });
}

/** Kayıtlı kullanıcı ekrandan girer: telefon, kod (geliştirme modunda yanıttan), ana sayfa. */
export async function signIn(page: Page, nationalPhone: string) {
  await page.goto('/');
  await page.getByLabel('Cep telefonu').fill(nationalPhone);
  const otp = page.waitForResponse((r) => r.url().endsWith('/auth/otp') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Kodu gönder' }).click();
  await page.getByLabel('Doğrulama kodu').fill(((await (await otp).json()) as { devCode: string }).devCode);
  const verify = page.getByRole('button', { name: 'Doğrula' });
  if (await verify.isEnabled().catch(() => false)) await verify.click().catch(() => undefined);
  await expect(shown(page.getByText('Hoş geldin'))).toBeVisible();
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

let watched: { name: string; page: Page; failures: string[] }[] = [];

/** Sunucunun 4xx/5xx yanıtları ve sayfa hataları toplanır; test düşerse ekranla birlikte günlüğe yazılır. */
export function watchFailures(page: Page, name = 'telefon') {
  const failures: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failures.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
  watched.push({ name, page, failures });
}

/**
 * Test düşerse ekrandaki metin ve hatalı istekler günlüğe yazılır. Her test dosyası en üstte bir kez çağırır:
 * ortak modüldeki bir kanca yalnızca onu ilk yükleyen dosyaya bağlanıyordu.
 */
export function dumpScreenOnFailure() {
  test.afterEach(async ({}, info) => {
    const pages = watched;
    watched = [];
    if (info.status === info.expectedStatus) return;
    // CI'da artefakt indirilemiyor; her telefonun ekranı ve hatalı istekleri günlükten okunur.
    for (const current of pages) {
      console.log(`--- [${current.name}] URL:`, current.page.url());
      console.log(`--- [${current.name}] Ekrandaki metin:\n` + (await current.page.innerText('body').catch(() => '(okunamadı)')).slice(0, 2500));
      console.log(`--- [${current.name}] Hatalı istekler ve sayfa hataları:\n` + current.failures.slice(-20).join('\n'));
    }
  });
}

/** Yönetici paneline giriş (UC-08): telefon, kod (geliştirme modunda yanıttan). */
export async function signInAdminPanel(page: Page, adminUrl: string, e164Phone: string) {
  await page.goto(adminUrl);
  await page.getByLabel('Telefon numarası').fill(e164Phone.slice(3));
  const otp = page.waitForResponse((r) => r.url().endsWith('/auth/otp') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Kod gönder' }).click();
  await page.getByLabel('Doğrulama kodu').fill(((await (await otp).json()) as { devCode: string }).devCode);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { name: 'Onay bekleyen başvurular' })).toBeVisible();
}
