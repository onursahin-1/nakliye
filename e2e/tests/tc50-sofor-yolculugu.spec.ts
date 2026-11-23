import { expect, type Page, test } from '@playwright/test';

import { Api, fixture, json, randomPhone } from './api';

/**
 * TC-50 (uçtan uca): şoför uygulamayı ekrandan kullanır; işveren ve yönetici adımları API'den atılır.
 * Kayıt (UC-07) → yönetici onayı (UC-08) → yük pazarı (UC-03) → talep (UC-04) → eşleşme → varış, yükleme,
 * yola çıkış, teslim (UC-05, UC-12) → işveren onayı → puan (UC-06). Gerçek sunucu, veritabanı ve dosya deposu.
 */
let current: { page: Page; failures: string[] } | null = null;

test.afterEach(async ({}, info) => {
  if (!current || info.status === info.expectedStatus) return;
  // CI'da artefakt indirilemiyor; hata olursa ekrandaki metin ve hatalı istekler günlüğe yazılır.
  console.log('--- URL:', current.page.url());
  console.log('--- Ekrandaki metin:\n' + (await current.page.innerText('body').catch(() => '(okunamadı)')).slice(0, 3000));
  console.log('--- Hatalı istekler ve sayfa hataları:\n' + current.failures.slice(-20).join('\n'));
});

test('TC-50: şoför kayıttan puana kadar bir işi uygulamadan tamamlar', async ({ page, context }) => {
  current = watch(page);
  const admin = await Api.signInAdmin();
  const shipper = await Api.activeShipper(admin);
  const listing = await shipper.publishListing();
  // UC-03 adım 1: konum izni var; telefon Nilüfer ilçe merkezinde.
  await context.setGeolocation({ latitude: listing.nilufer.latitude, longitude: listing.nilufer.longitude });

  // UC-07: telefon, kod, rol.
  const phone = randomPhone();
  await page.goto('/');
  await page.getByLabel('Cep telefonu').fill(phone.national);
  const otp = page.waitForResponse((r) => r.url().endsWith('/auth/otp') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Kodu gönder' }).click();
  const { devCode } = (await (await otp).json()) as { devCode: string };
  await page.getByLabel('Doğrulama kodu').fill(devCode);
  const verifyButton = page.getByRole('button', { name: 'Doğrula' });
  if (await verifyButton.isEnabled().catch(() => false)) await verifyButton.click().catch(() => undefined);
  const registered = page.waitForResponse((r) => r.url().endsWith('/auth/register'));
  await page.getByRole('button', { name: /Şoförüm/ }).click();
  const session = (await (await registered).json()) as { accessToken: string; user: { id: string } };
  const driver = await Api.withToken(session.accessToken, session.user.id);

  // Kayıt 4/4: ad soyad, ehliyet (geçerlilik + ön/arka), SRC; fotoğraflar ekrandan seçilir.
  await page.getByLabel('Ad soyad').fill('Mehmet Demir');
  const validUntil = `1208${new Date().getFullYear() + 3}`;
  await page.getByLabel('Sürücü belgesi (ehliyet) geçerlilik tarihi').pressSequentially(validUntil);
  await page.getByLabel('SRC belgesi geçerlilik tarihi').pressSequentially(validUntil);
  for (let slot = 0; slot < 3; slot++) {
    await choosePhoto(page, page.getByRole('button', { name: 'Fotoğraf çek' }).first(), 'belge.jpg');
    await expect(page.getByRole('button', { name: 'Fotoğraf çek' })).toHaveCount(3 - slot, { timeout: 30_000 });
  }
  await page.getByRole('button', { name: 'Onaya gönder' }).click();
  await expect(shown(page.getByText(/inceleniyor/i))).toBeVisible();

  // UC-08: yönetici belgeleri onaylar; şoför tercihlerini kaydeder (FR-05).
  await admin.decide(driver.userId!, ['driverLicense', 'src']);
  await json(
    await driver.http.put('/me/preferences', {
      data: {
        vehicle: { plate: `16 MK ${1000 + Math.floor(Math.random() * 8999)}`, trailerType: 'curtainsider', capacityTons: 26 },
        adrClasses: [],
        cargoTypes: ['dryFood', 'generalPallet'],
        regions: ['marmara', 'centralAnatolia'],
        maxDistanceKm: 1000,
      },
    }),
  );

  // Uygulama öne gelince hesap durumu yenilenir; ana sayfada yük pazarı açılır.
  await page.getByRole('button', { name: 'Ana sayfaya dön' }).click();
  await comeBackToTheApp(page);
  await page.getByRole('button', { name: 'Yük ara' }).click();

  // UC-03: ilan listede; UC-04: "İşi al".
  const card = page.getByRole('button', { name: /Nilüfer → Sincan/ });
  await widenSearchUntilVisible(page, card);
  await card.first().click();
  await expect(shown(page.getByText('Sana geçecek'))).toBeVisible();
  await page.getByRole('button', { name: 'İşi al' }).click();
  await expect(page.getByRole('button', { name: 'Talebi geri çek' })).toBeVisible();

  // İşveren talebi onaylar; şoför "Taleplerim"den işi açar.
  const requests = await json<{ id: string }[]>(await shipper.http.get(`/listings/${listing.id}/requests`));
  const job = await json<{ id: string }>(await shipper.http.post(`/listings/${listing.id}/requests/${requests[0].id}/approve`));
  await page.goBack();
  await page.goBack();
  await page.getByRole('button', { name: 'Taleplerim' }).click();
  await page.getByRole('button', { name: 'Bursa → Ankara' }).click();
  await expect(shown(page.getByText('SIRADAKİ ADIM'))).toBeVisible();

  // UC-12 + UC-05: varış, yükleme fotoğrafı, yola çıkış, teslim fotoğrafı.
  await page.getByRole('button', { name: 'Yükleme noktasındayım' }).click();
  // Varıştan sonra ekran yükleme fotoğrafını ister ("Fotoğraf çek / Galeriden seç").
  await expect(shown(page.getByText('Yükleme bitince yüklenmiş aracın fotoğrafını ekle.'))).toBeVisible();
  await choosePhoto(page, page.getByRole('button', { name: 'Fotoğraf çek' }), 'yuk.jpg');
  await expect(page.getByRole('button', { name: 'Yola çıktım' })).toBeVisible();
  await page.getByRole('button', { name: 'Yola çıktım' }).click();
  await choosePhoto(page, page.getByRole('button', { name: 'Fotoğraf çek' }), 'yuk.jpg');
  await expect(shown(page.getByText('Teslim edildi', { exact: true }))).toBeVisible();
  const statusOf = async () => (await json<{ status: string }>(await shipper.http.get(`/jobs/${job.id}`))).status;
  await expect.poll(statusOf).toBe('delivered');

  // İşveren teslimi onaylar; şoför iş ekranında makbuzu ve puanlama kartını görür (UC-06).
  await json(await shipper.http.post(`/jobs/${job.id}/confirm`));
  await comeBackToTheApp(page);
  await expect(shown(page.getByText('Makbuz no'))).toBeVisible();
  // Dört başlık (genel, zamanında hazır, iletişim, ödeme hızı) çizilmeden sayılırsa bazıları atlanır.
  const fiveStars = page.getByRole('button', { name: /: 5 yıldız$/ }).filter({ visible: true });
  await expect(fiveStars).toHaveCount(4);
  for (let i = 0; i < 4; i++) await fiveStars.nth(i).click();
  await page.getByLabel('Yorum (isteğe bağlı)').fill('Yük hazırdı, ödeme hızlı geldi.');
  await page.getByRole('button', { name: 'Gönder' }).click();

  // Karşı tarafın puanı işveren kendi puanını verene kadar gizlidir; şoförün verdiği puan kendi görünümünde.
  await expect(page.getByRole('button', { name: 'Gönder' })).toBeHidden();
  const rating = await json<{ canRate: boolean; given: { overall: number; comment: string } | null }>(await driver.http.get(`/jobs/${job.id}/rating`));
  const done = await json<{ status: string }>(await shipper.http.get(`/jobs/${job.id}`));
  expect(done.status).toBe('completed');
  expect(rating.canRate).toBe(false);
  expect(rating.given?.overall).toBe(5);
  expect(rating.given?.comment).toBe('Yük hazırdı, ödeme hızlı geldi.');
});

/** Gezinme yığınındaki önceki ekranlar DOM'da gizli kalır; yalnızca görünen metin aranır. */
function shown(locator: ReturnType<Page['getByText']>) {
  return locator.filter({ visible: true }).first();
}

/** Kamera/galeri düğmesi web'de dosya penceresi açar; test fotoğrafı seçilir. */
async function choosePhoto(page: Page, button: ReturnType<Page['getByRole']>, name: string) {
  const chooser = page.waitForEvent('filechooser');
  await button.click();
  await (await chooser).setFiles({ name, mimeType: 'image/jpeg', buffer: fixture(name) });
}

/**
 * Telefonda uygulamayı arka plana atıp geri açmak: önbellek 30 sn taze sayılır, sonra uygulama öne gelince
 * sorgular yenilenir (api/queryClient.ts). Web'de bu, sayfanın gizlenip görünür olmasıdır.
 */
async function comeBackToTheApp(page: Page) {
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
async function widenSearchUntilVisible(page: Page, card: ReturnType<Page['getByRole']>) {
  for (const link of ['7 güne uzat', 'Yine de tüm ilanları göster', 'Uymayanları da göster']) {
    if (await card.first().isVisible({ timeout: 10_000 }).catch(() => false)) return;
    const widen = page.getByRole('button', { name: link });
    if (await widen.isVisible().catch(() => false)) await widen.click();
  }
  await expect(card.first()).toBeVisible();
}

/** Sunucunun 4xx/5xx yanıtları ve sayfa hataları; test düşerse yazdırılır. */
function watch(page: Page): { page: Page; failures: string[] } {
  const failures: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failures.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
  return { page, failures };
}
