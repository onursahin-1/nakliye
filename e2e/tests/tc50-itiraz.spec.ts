import { expect, test } from '@playwright/test';

import { ADMIN_PHONE, Api, fixture, json } from './api';
import { comeBackToTheApp, dumpScreenOnFailure, shown, signIn, watchFailures } from './ui';

dumpScreenOnFailure();

const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:5173';

/**
 * TC-50 itiraz (UC-14, protokolün isteğe bağlı bölümü): işveren teslimden sonra telefondan itiraz eder, şoför
 * telefondan yanıtlar, yönetici panelde yazışmayı ve fotoğrafı görüp kısmi ödeme kararı verir. Üç ekran aynı anda.
 */
test('TC-50: itiraz — işveren itiraz eder, şoför yanıtlar, yönetici panelden karar verir', async ({ page: shipperPage, browser, baseURL }) => {
  test.setTimeout(420_000);
  const admin = await Api.signInAdmin();
  const shipper = await Api.activeShipper(admin);
  const driver = await Api.activeDriver(admin);
  const listing = await shipper.publishListing();
  const requestId = await driver.requestListing(listing.id);
  const job = await json<{ id: string }>(await shipper.http.post(`/listings/${listing.id}/requests/${requestId}/approve`));
  // Şoför fotoğraflı mesaj yazar ve teslim eder (API).
  await json(
    await driver.http.post(`/jobs/${job.id}/messages`, {
      multipart: { text: 'Paletler böyle bağlandı.', photo: { name: 'palet.jpg', mimeType: 'image/jpeg', buffer: fixture('yuk.jpg') } },
    }),
  );
  await driver.drive(job.id, 'delivered');

  const options = { baseURL, viewport: { width: 400, height: 860 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' };
  const driverContext = await browser.newContext(options);
  const driverPage = await driverContext.newPage();
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const adminPage = await adminContext.newPage();
  watchFailures(shipperPage, 'işveren');
  watchFailures(driverPage, 'şoför');
  watchFailures(adminPage, 'yönetici');
  const job$ = async () => json<{ status: string; dispute: { status: string; driverAmount: number | null } | null }>(await shipper.http.get(`/jobs/${job.id}`));

  // UC-14 adım 1–2: işveren itiraz eder.
  await signIn(shipperPage, shipper.phone!);
  await shipperPage.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }).click();
  await shown(shipperPage.getByRole('button', { name: 'İşi aç' })).click();
  await shown(shipperPage.getByRole('button', { name: 'Sorun var, itiraz et' })).click();
  await shipperPage.getByRole('radio', { name: 'Eksik ya da hasarlı', exact: true }).click();
  await shown(shipperPage.getByLabel('Ne oldu?')).fill('İki palet ezik geldi, koliler ıslak.');
  await shown(shipperPage.getByRole('button', { name: 'İtirazı gönder' })).click();
  await expect.poll(async () => (await job$()).status).toBe('disputed');

  // Adım 3–4: şoför telefondan yanıtlar.
  await signIn(driverPage, driver.phone!);
  await driverPage.getByRole('button', { name: 'Taleplerim' }).click();
  await driverPage.getByRole('button', { name: 'Bursa → Ankara' }).click();
  await expect(shown(driverPage.getByText('İki palet ezik geldi, koliler ıslak.'))).toBeVisible();
  await shown(driverPage.getByLabel('Yanıtın')).fill('Yükleme fotoğrafında paletler sağlam; ıslaklık boşaltmada olmuş olabilir.');
  await shown(driverPage.getByRole('button', { name: 'Yanıtı gönder' })).click();
  await expect(shown(driverPage.getByText('Yükleme fotoğrafında paletler sağlam; ıslaklık boşaltmada olmuş olabilir.'))).toBeVisible();

  // Adım 5–6: yönetici panelde girer, yazışmayı ve fotoğrafı görür, kısmi ödeme kararı verir.
  await adminPage.goto(ADMIN_URL);
  await adminPage.getByLabel('Telefon numarası').fill(ADMIN_PHONE.slice(3));
  const otp = adminPage.waitForResponse((r) => r.url().endsWith('/auth/otp') && r.request().method() === 'POST');
  await adminPage.getByRole('button', { name: 'Kod gönder' }).click();
  await adminPage.getByLabel('Doğrulama kodu').fill(((await (await otp).json()) as { devCode: string }).devCode);
  await adminPage.getByRole('button', { name: 'Giriş yap' }).click();
  await adminPage.getByRole('link', { name: /İtirazlar/ }).click();
  await adminPage.goto(`${ADMIN_URL}/#/itiraz/${job.id}`);
  await expect(adminPage.getByText('İki palet ezik geldi, koliler ıslak.')).toBeVisible();
  await expect(adminPage.getByRole('region', { name: 'Yazışma' }).getByText('Paletler böyle bağlandı.')).toBeVisible();
  await adminPage.getByRole('button', { name: 'Kısmi ödeme' }).click();
  await adminPage.getByLabel(/Şoföre geçecek tutar/).fill('15000');
  await adminPage.getByLabel('Gerekçe (iki tarafa gösterilir)').fill('İki palet hasarlı; hasarlı palet bedeli işverene iade edildi.');
  await adminPage.getByRole('button', { name: 'Kararı uygula' }).click();
  await adminPage.getByRole('button', { name: 'Evet, uygula' }).click();
  await expect(adminPage.getByText(/Kısmi ödeme · şoföre/)).toBeVisible();

  // Adım 7: iş tamamlanır; iki telefon kararı görür.
  const decided = await job$();
  expect(decided.status).toBe('completed');
  expect(decided.dispute?.driverAmount).toBe(15000);
  await comeBackToTheApp(driverPage);
  await expect(shown(driverPage.getByText('Tamamlandı'))).toBeVisible();
  await expect(shown(driverPage.getByText('İki palet hasarlı; hasarlı palet bedeli işverene iade edildi.'))).toBeVisible();
  const driverInbox = await json<{ items: { kind: string }[] }>(await driver.http.get('/notifications'));
  expect(driverInbox.items.map((n) => n.kind)).toContain('disputeDecided');
  await driverContext.close();
  await adminContext.close();
});
