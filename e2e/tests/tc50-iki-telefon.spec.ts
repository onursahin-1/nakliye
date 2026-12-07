import { expect, test } from '@playwright/test';

import { Api, json } from './api';
import { choosePhoto, comeBackToTheApp, dumpScreenOnFailure, foreground, shown, signIn, watchFailures } from './ui';

dumpScreenOnFailure();

/**
 * TC-50 iki telefon (protokol D1–D7, E1): şoför ve işveren aynı anda iki ayrı oturumda. Mesajlaşma (UC-13),
 * varış ve gecikme bildirimi (UC-12), bağlantısızken kaydedilen adım (UC-12 4a, tarayıcı çevrimdışı yapılır),
 * teslim ve onay. Eşleşmeye kadarki adımlar API'den.
 */
test('TC-50: iki telefon — mesaj, varış, çevrimdışı adım, gecikme, teslim ve onay', async ({ page: driverPage, browser, baseURL }) => {
  // İki kez "uygulamaya geri dönme" (31 sn) ve mesajın karşıya düşmesi beklenir.
  test.setTimeout(420_000);
  const admin = await Api.signInAdmin();
  const shipper = await Api.activeShipper(admin);
  const driver = await Api.activeDriver(admin);
  const listing = await shipper.publishListing();
  const requestId = await driver.requestListing(listing.id);
  const job = await json<{ id: string }>(await shipper.http.post(`/listings/${listing.id}/requests/${requestId}/approve`));

  const shipperContext = await browser.newContext({ baseURL, viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const shipperPage = await shipperContext.newPage();
  watchFailures(driverPage, 'şoför');
  watchFailures(shipperPage, 'işveren');

  // İki telefon da ekrandan girer ve işi açar.
  await signIn(driverPage, driver.phone!);
  await driverPage.getByRole('button', { name: 'Taleplerim' }).click();
  await shown(driverPage.getByRole('button', { name: 'Bursa → Ankara', exact: true })).click();
  await expect(shown(driverPage.getByText('SIRADAKİ ADIM'))).toBeVisible();
  await signIn(shipperPage, shipper.phone!);
  await shipperPage.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }).click();
  await shown(shipperPage.getByRole('button', { name: 'İşi aç', exact: true })).click();
  await expect(shown(shipperPage.getByText('Mehmet Demir'))).toBeVisible();

  // D1 (UC-13): şoför yazar, işveren görür ve yanıtlar; yanıt şoföre ulaşır.
  await shown(driverPage.getByRole('button', { name: 'Mesajlar' })).click();
  await shown(driverPage.getByLabel('Mesajın')).fill("Yarın 08:00'de rampadayım.");
  await shown(driverPage.getByRole('button', { name: 'Gönder' })).click();
  await expect(shown(driverPage.getByText("Yarın 08:00'de rampadayım."))).toBeVisible();
  await shown(shipperPage.getByRole('button', { name: 'Mesajlar' })).click();
  await expect(shown(shipperPage.getByText("Yarın 08:00'de rampadayım."))).toBeVisible();
  await shown(shipperPage.getByLabel('Mesajın')).fill('Tamam, 3 numaralı rampa.');
  await shown(shipperPage.getByRole('button', { name: 'Gönder' })).click();
  await expect(shown(driverPage.getByText('Tamam, 3 numaralı rampa.'))).toBeVisible({ timeout: 45_000 });
  await driverPage.goBack();
  await shipperPage.goBack();

  // D2–D3: varış ve yükleme fotoğrafı.
  await shown(driverPage.getByRole('button', { name: 'Yükleme noktasındayım' })).click();
  await expect(shown(driverPage.getByText('Yükleme bitince yüklenmiş aracın fotoğrafını ekle.'))).toBeVisible();
  await choosePhoto(driverPage, shown(driverPage.getByRole('button', { name: 'Fotoğraf çek' })), 'yuk.jpg');
  await expect(shown(driverPage.getByRole('button', { name: 'Yola çıktım' }))).toBeVisible();

  // D4–D5 (UC-12 4a): bağlantı yokken "Yola çıktım" cihazda bekler; bağlantı gelince kendi saatiyle gönderilir.
  await driverPage.context().setOffline(true);
  await shown(driverPage.getByRole('button', { name: 'Yola çıktım' })).click();
  await expect(shown(driverPage.getByText(/Bağlantı yok\. Cihazda bekleyen adımlar: Yola çıktım/))).toBeVisible();
  await expect(shown(driverPage.getByText('Teslim edince teslim fotoğrafını ekle.'))).toBeVisible();
  const statusOf = async () => (await json<{ status: string }>(await shipper.http.get(`/jobs/${job.id}`))).status;
  expect(await statusOf()).toBe('loaded');
  await driverPage.waitForTimeout(3_000);
  await driverPage.context().setOffline(false);
  await foreground(driverPage);
  await expect.poll(statusOf, { timeout: 45_000 }).toBe('inTransit');
  await expect(shown(driverPage.getByText(/Bağlantı yok\./))).toBeHidden();
  const afterOffline = await json<{ events: { status: string; note: string | null }[] }>(await shipper.http.get(`/jobs/${job.id}`));
  expect(afterOffline.events.find((e) => e.status === 'inTransit')?.note).toContain('Çevrimdışı kaydedildi');

  // D6: gecikme bildirimi işverenin ekranına düşer.
  await shown(driverPage.getByRole('button', { name: 'Gecikme bildir' })).click();
  await driverPage.getByRole('radio', { name: /^Gecikme: / }).first().click();
  await shown(driverPage.getByLabel('Neden?')).fill('Gümrük kuyruğu uzun.');
  await shown(driverPage.getByRole('button', { name: 'Gecikmeyi bildir' })).click();
  await comeBackToTheApp(shipperPage);
  await expect(shown(shipperPage.getByText(/^Gecikme: tahmini varış/))).toBeVisible();
  await expect(shown(shipperPage.getByText('Gümrük kuyruğu uzun.'))).toBeVisible();

  // D7 + E1: teslim fotoğrafı; işveren onaylar, şoför makbuzu görür.
  await choosePhoto(driverPage, shown(driverPage.getByRole('button', { name: 'Fotoğraf çek' })), 'yuk.jpg');
  await expect.poll(statusOf).toBe('delivered');
  await comeBackToTheApp(shipperPage);
  await shown(shipperPage.getByRole('button', { name: 'Teslimi onayla' })).click();
  await expect(shown(shipperPage.getByText('Tamamlandı'))).toBeVisible();
  await comeBackToTheApp(driverPage);
  await expect(shown(driverPage.getByText('Makbuz no'))).toBeVisible();

  // FR-16: işverenin bildirim kutusunda varış, mesaj ve gecikme bildirimleri.
  const inbox = await json<{ items: { title: string }[] }>(await shipper.http.get('/notifications'));
  const titles = inbox.items.map((n) => n.title);
  expect(titles).toContain('Şoför yükleme noktasında');
  expect(titles).toContain('Gecikme bildirildi');
  await shipperContext.close();
});
