import { expect, test } from '@playwright/test';

import { ADMIN_PHONE, Api } from './api';
import { choosePhoto, comeBackToTheApp, dumpScreenOnFailure, shown, signIn, signInAdminPanel, watchFailures } from './ui';

dumpScreenOnFailure();

const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:5173';

/**
 * TC-50 başvuru onayı (UC-07 + UC-08, 3a reddetme ve yeniden yükleme): yönetici panelde başvuruyu açar, SRC'yi
 * hazır gerekçeyle reddeder; şoför telefonda gerekçeyi görüp belgeyi yeniden yükler; yönetici onaylar ve hesap açılır.
 */
test('TC-50: yönetici panelden reddeder, şoför düzeltir, yönetici onaylayıp hesabı açar', async ({ page: driverPage, browser }) => {
  test.setTimeout(420_000);
  const name = `Deneme Şoför ${Math.random().toString(36).slice(2, 7).replace(/\d/g, 'k')}`;
  const driver = await Api.submittedDriver(name);
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const adminPage = await adminContext.newPage();
  watchFailures(driverPage, 'şoför');
  watchFailures(adminPage, 'yönetici');

  // UC-08 adım 1–4: kuyrukta başvuru; belgeler açılır, SRC hazır gerekçeyle reddedilir.
  await signInAdminPanel(adminPage, ADMIN_URL, ADMIN_PHONE);
  await expect(adminPage.getByText(name)).toBeVisible();
  await adminPage.goto(`${ADMIN_URL}/#/basvuru/${driver.userId}`);
  await expect(adminPage.getByRole('heading', { name })).toBeVisible();
  await adminPage.getByRole('button', { name: 'Onayla' }).first().click();
  await adminPage.getByRole('button', { name: 'Reddet' }).nth(1).click();
  await adminPage.getByRole('group', { name: 'Hazır gerekçeler' }).getByRole('button').first().click();
  await adminPage.getByRole('button', { name: 'Reddet ve gerekçeleri gönder' }).click();
  await expect(adminPage.getByText(/reddedildi/i).first()).toBeVisible();

  // 3a: şoför telefonda reddi ve gerekçeyi görür, SRC'yi yeniden yükleyip gönderir.
  await signIn(driverPage, driver.phone!);
  await shown(driverPage.getByRole('button', { name: 'Başvuru durumunu gör' })).click();
  await expect(shown(driverPage.getByText(/Gerekçe:/))).toBeVisible();
  await shown(driverPage.getByRole('button', { name: 'Belgeleri düzelt' })).click();
  const change = shown(driverPage.getByRole('button', { name: 'Değiştir' }));
  if (await change.isVisible().catch(() => false)) await change.click();
  await choosePhoto(driverPage, shown(driverPage.getByRole('button', { name: 'Fotoğraf çek' })), 'belge.jpg');
  // Reddedilen belgenin eski tarihi taşınmaz; yeni belge için tarih yazılır.
  const date = shown(driverPage.getByLabel('SRC belgesi geçerlilik tarihi'));
  const validUntil = `1208${new Date().getFullYear() + 3}`;
  await date.pressSequentially(validUntil, { delay: 80 });
  await expect(date).toHaveValue(`12.08.${validUntil.slice(4)}`);
  await shown(driverPage.getByRole('button', { name: 'Onaya gönder' })).click();
  await expect(shown(driverPage.getByText(/inceleniyor/i))).toBeVisible();

  // Yönetici yeniden açar: yalnızca yeni SRC bekliyor; onaylayınca hesap açılır.
  await adminPage.goto(`${ADMIN_URL}/#/`);
  await adminPage.goto(`${ADMIN_URL}/#/basvuru/${driver.userId}`);
  await expect(adminPage.getByRole('heading', { name })).toBeVisible();
  await adminPage.getByRole('button', { name: 'Onayla' }).first().click();
  await adminPage.getByRole('button', { name: 'Onayla ve hesabı aç' }).click();

  // Şoför uygulamaya dönünce yük arayabilir.
  await driverPage.goBack().catch(() => undefined);
  await comeBackToTheApp(driverPage);
  await expect(shown(driverPage.getByRole('button', { name: 'Yük ara' }))).toBeVisible();
  await adminContext.close();
});
