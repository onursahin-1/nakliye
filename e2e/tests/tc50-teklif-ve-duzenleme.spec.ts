import { expect, test } from '@playwright/test';

import { Api, json } from './api';
import { dumpScreenOnFailure, shown, signIn, watchFailures } from './ui';

dumpScreenOnFailure();

const uniqueName = (prefix: string) => `${prefix} ${Math.random().toString(36).slice(2, 7).replace(/\d/g, 'k')}`;

/** TC-50 teklif (UC-10): işveren uygun şoföre telefondan teklif gönderir, şoför telefondan kabul eder. */
test('TC-50: işveren uygun şoföre teklif gönderir, şoför kabul edip işi açar', async ({ page: shipperPage, browser, baseURL }) => {
  test.setTimeout(300_000);
  const admin = await Api.signInAdmin();
  const shipper = await Api.activeShipper(admin);
  const name = uniqueName('Teklif Şoför');
  const driver = await Api.activeDriver(admin, name);
  const listing = await shipper.publishListing();
  const driverContext = await browser.newContext({ baseURL, viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const driverPage = await driverContext.newPage();
  watchFailures(shipperPage, 'işveren');
  watchFailures(driverPage, 'şoför');

  // UC-10 adım 1–4: ilan → uygun şoförler → bu şoföre teklif.
  await signIn(shipperPage, shipper.phone!);
  await shipperPage.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }).click();
  await shown(shipperPage.getByRole('button', { name: 'Uygun şoförleri gör ve teklif gönder' })).click();
  const card = shipperPage
    .locator('div')
    .filter({ hasText: name })
    .filter({ has: shipperPage.getByRole('button', { name: 'Teklif gönder' }) })
    .last();
  await card.getByRole('button', { name: 'Teklif gönder' }).click();
  await expect.poll(async () => (await json<{ listingId: string; direction: string; status: string }[]>(await driver.http.get('/me/requests'))).find((r) => r.listingId === listing.id)?.status).toBe('pending');

  // Adım 5–6: şoför teklifi görür, kabul eder; iş ekranı açılır (H23).
  await signIn(driverPage, driver.phone!);
  await driverPage.getByRole('button', { name: 'Taleplerim' }).click();
  await shown(driverPage.getByRole('button', { name: 'Bursa → Ankara', exact: true })).click();
  await shown(driverPage.getByRole('button', { name: 'Teklifi kabul et' })).click();
  await shown(driverPage.getByRole('button', { name: 'Evet, işi alıyorum' })).click();
  await expect(driverPage).toHaveURL(/\/is\/[0-9a-f-]+/);
  await expect(shown(driverPage.getByText('SIRADAKİ ADIM'))).toBeVisible();
  const jobs = await json<{ listingId: string; status: string }[]>(await shipper.http.get('/me/jobs'));
  expect(jobs.find((j) => j.listingId === listing.id)?.status).toBe('matched');
  await driverContext.close();
});

/**
 * TC-50 ilan düzenleme ve iptal (UC-09): işveren talep almış ilanın navlununu telefondan değiştirir; şoförün talebi
 * kapanır ve bildirim alır (yeni koşulları görüp yeniden talep etmesi gerekir). Sonra ilanı gerekçeyle iptal eder.
 */
test('TC-50: işveren ilanı düzenler (talep yenilenmeye düşer) ve iptal eder', async ({ page }) => {
  test.setTimeout(300_000);
  const admin = await Api.signInAdmin();
  const shipper = await Api.activeShipper(admin);
  const driver = await Api.activeDriver(admin, uniqueName('Talep Şoför'));
  const listing = await shipper.publishListing();
  const requestId = await driver.requestListing(listing.id);
  watchFailures(page, 'işveren');

  // UC-09 adım 1–5: düzenle → zaman → yük → navlun 20.000 → kaydet.
  await signIn(page, shipper.phone!);
  await page.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }).click();
  await shown(page.getByRole('button', { name: 'Düzenle' })).click();
  await shown(page.getByRole('button', { name: 'Devam: Yük bilgileri' })).click();
  await shown(page.getByRole('button', { name: 'Devam: Navlun' })).click();
  await shown(page.getByLabel('Navlun (TL)')).fill('20000');
  await shown(page.getByRole('button', { name: 'Değişiklikleri kaydet' })).click();
  await expect.poll(async () => (await json<{ id: string; freight: number }[]>(await shipper.http.get('/me/listings'))).find((l) => l.id === listing.id)?.freight).toBe(20000);
  const mine = await json<{ id: string; status: string }[]>(await driver.http.get('/me/requests'));
  expect(mine.find((r) => r.id === requestId)?.status).toBe('superseded');
  const driverInbox = await json<{ items: { kind: string; listingId: string | null }[] }>(await driver.http.get('/notifications'));
  expect(driverInbox.items).toContainEqual(expect.objectContaining({ kind: 'listingRevised', listingId: listing.id }));

  // UC-09 2a: iptal, gerekçeyle.
  await shown(page.getByRole('button', { name: 'İlanı iptal et' })).click();
  await shown(page.getByLabel('İptal gerekçesi')).fill('Müşteri siparişi erteledi.');
  await shown(page.getByRole('button', { name: 'İlanı iptal et' })).click();
  await expect.poll(async () => (await json<{ id: string; status: string }[]>(await shipper.http.get('/me/listings'))).find((l) => l.id === listing.id)?.status).toBe('cancelled');
  const market = await driver.http.get(`/market/listings/${listing.id}`);
  expect(market.status()).toBe(404);
});
