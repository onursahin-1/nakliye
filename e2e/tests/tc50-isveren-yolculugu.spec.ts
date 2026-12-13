import { expect, test } from '@playwright/test';

import { Api, json, randomPhone } from './api';
import { choosePhoto, comeBackToTheApp, dumpScreenOnFailure, shown, watchFailures } from './ui';

const PDF = Buffer.from('%PDF-1.7 vergi levhası');


dumpScreenOnFailure();

/**
 * TC-50 işveren tarafı (protokol A, C1, C4, E1–E2): işveren ekrandan kaydolur, vergi levhasını yükler, ilan
 * sihirbazıyla ilan yayınlar, şoförün talebini onaylar, teslimi onaylar ve şoförü puanlar. Şoför ve yönetici API'den.
 */
test('TC-50: işveren kayıttan puana kadar bir ilanı uygulamadan yönetir', async ({ page }) => {
  watchFailures(page);
  const admin = await Api.signInAdmin();
  const driver = await Api.activeDriver(admin);

  // UC-07: telefon, kod, rol.
  await page.goto('/');
  await page.getByLabel('Cep telefonu').fill(randomPhone().national);
  const otp = page.waitForResponse((r) => r.url().endsWith('/auth/otp') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Kodu gönder' }).click();
  await page.getByLabel('Doğrulama kodu').fill(((await (await otp).json()) as { devCode: string }).devCode);
  const verifyButton = page.getByRole('button', { name: 'Doğrula' });
  if (await verifyButton.isEnabled().catch(() => false)) await verifyButton.click().catch(() => undefined);
  const registered = page.waitForResponse((r) => r.url().endsWith('/auth/register'));
  await page.getByRole('button', { name: /İşverenim/ }).click();
  const session = (await (await registered).json()) as { accessToken: string; user: { id: string } };
  const shipperId = session.user.id;
  const shipper = await Api.withToken(session.accessToken, shipperId);

  // Kayıt 4/4: firma bilgileri ve vergi levhası (PDF, "Dosya seç").
  await page.getByLabel('Firma unvanı').fill('Kuzey Lojistik Ltd. Şti.');
  await page.getByLabel('Vergi kimlik numarası').fill(validTaxNumber());
  await page.getByLabel('Yetkili kişi').fill('Elif Arslan');
  const validity = page.getByLabel('Vergi levhası geçerlilik tarihi');
  if (await validity.isVisible().catch(() => false)) await validity.pressSequentially(`3112${new Date().getFullYear() + 1}`);
  await choosePhoto(page, page.getByRole('button', { name: 'Dosya seç' }).first(), 'levha.pdf', 'application/pdf', PDF);
  await page.getByRole('button', { name: 'Onaya gönder' }).click();
  await expect(shown(page.getByText(/inceleniyor/i))).toBeVisible();

  // UC-08: yönetici onaylar; uygulama öne gelince işveren ilan verebilir.
  await admin.decide(shipperId, ['taxCertificate']);
  await page.getByRole('button', { name: 'Ana sayfaya dön' }).click();
  await comeBackToTheApp(page);
  await page.getByRole('button', { name: 'Yeni ilan oluştur' }).click();

  // UC-02 sihirbaz 1/5: güzergah.
  await pickPlace(page, 'Yükleme yeri', 'Nilüfer', 'Nilüfer, Bursa');
  await page.getByLabel('Yükleme yeri açık adres').fill('Nilüfer OSB, Kayapa Cd. 12');
  await pickPlace(page, 'Teslim yeri', 'Sincan', 'Sincan, Ankara');
  await page.getByLabel('Teslim yeri açık adres').fill('Sincan 1. OSB, Ahi Evran Cd. 5');
  await page.getByRole('button', { name: 'Devam: Zaman' }).click();
  // 2/5: varsayılan zaman (yarın 08–12 yükleme, ertesi gün teslim).
  await page.getByRole('button', { name: 'Devam: Yük bilgileri' }).click();
  // 3/5: yük.
  await page.getByRole('radio', { name: 'Gıda (kuru)' }).click();
  await page.getByRole('radio', { name: 'Tenteli dorse' }).click();
  await page.getByLabel('Ağırlık').fill('18');
  await page.getByLabel('Palet sayısı').fill('33');
  await page.getByRole('button', { name: 'Devam: Navlun' }).click();
  // 4/5: navlun.
  await page.getByLabel('Navlun (TL)').fill('18500');
  await expect(shown(page.getByText('₺17.945'))).toBeVisible();
  await page.getByRole('button', { name: 'Devam: Kontrol et' }).click();
  // 5/5: kontrol ve yayın.
  const created = page.waitForResponse((r) => r.url().endsWith('/listings') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'İlanı yayınla' }).click();
  const listingId = ((await (await created).json()) as { listing: { id: string } }).listing.id;
  await page.getByRole('button', { name: 'İlanlarıma dön' }).click();

  // FR-16: uygun şoföre "uygun yük" bildirimi; şoför talep gönderir (UC-04).
  const inbox = await json<{ items: { kind: string; listingId: string | null }[] }>(await driver.http.get('/notifications'));
  expect(inbox.items).toContainEqual(expect.objectContaining({ kind: 'listingMatch', listingId }));
  await driver.requestListing(listingId);

  // İşveren ilanı açar, talebi onaylar; iş ekranı açılır.
  await page.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }).click();
  await shown(page.getByRole('button', { name: 'Kabul et', exact: true })).click();
  const approved = page.waitForResponse((r) => r.url().includes('/approve'));
  await page.getByRole('button', { name: 'Evet, bu şoförle eşleş' }).click();
  console.log('onay yanıtı:', (await approved).status());
  const jobs = await json<{ id: string; listingId: string }[]>(await shipper.http.get('/me/jobs'));
  expect(jobs.map((j) => j.listingId)).toContain(listingId);
  await expect(page).toHaveURL(/\/is\/[0-9a-f-]+/);
  await expect(shown(page.getByText('Mehmet Demir'))).toBeVisible();
  const jobId = /\/is\/([0-9a-f-]+)/.exec(page.url())?.[1];

  // Şoför teslim eder (API); işveren onaylar ve puanlar (UC-05, UC-06).
  await driver.drive(jobId!, 'delivered');
  await comeBackToTheApp(page);
  await page.getByRole('button', { name: 'Teslimi onayla' }).click();
  await expect(shown(page.getByText('Tamamlandı'))).toBeVisible();
  const fiveStars = page.getByRole('button', { name: /: 5 yıldız$/ }).filter({ visible: true });
  await expect(fiveStars).toHaveCount(4);
  for (let i = 0; i < 4; i++) await fiveStars.nth(i).click();
  await page.getByLabel('Yorum (isteğe bağlı)').fill('Zamanında teslim etti, yük sağlam.');
  await page.getByRole('button', { name: 'Gönder' }).click();
  await expect(shown(page.getByText('Verdiğin puan'))).toBeVisible();

  // E3: şoförün profilinde ortalama ve yorum; telefon görünmez.
  const ratings = await json<{ average: number; count: number; comments: { comment: string }[] }>(
    await driver.http.get(`/users/${driver.userId}/ratings`),
  );
  expect(ratings.average).toBe(5);
  expect(ratings.comments.map((c) => c.comment)).toContain('Zamanında teslim etti, yük sağlam.');
  expect(JSON.stringify(ratings)).not.toMatch(/\+90/);
});

/** Yer seçimi: arama kutusuna yazılır, sonuçtan ilçe seçilir. */
async function pickPlace(page: import('@playwright/test').Page, stop: string, query: string, option: string) {
  await page.getByRole('button', { name: `${stop}: İl ya da ilçe seç` }).click();
  // Yer penceresi kayarak açılır; önceki pencere kapanırken DOM'da kalabilir. Arama ve seçim açık pencerede yapılır,
  // pencere kapanınca sıradaki adıma geçilir.
  const sheet = page.getByRole('dialog').filter({ visible: true }).last();
  await sheet.getByLabel('İl ya da ilçe ara').fill(query);
  await sheet.getByRole('button', { name: option }).click();
  await expect(page.getByRole('dialog').filter({ visible: true })).toHaveCount(0);
}

/** Geçerli 10 haneli VKN (son hane kontrol basamağı; sunucudaki Vkn.CheckDigit ile aynı). */
function validTaxNumber(): string {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const sum = digits.reduce((total, digit, index) => {
    const shifted = (digit + 9 - index) % 10;
    const weighted = (shifted * 2 ** (9 - index)) % 9;
    return total + (shifted !== 0 && weighted === 0 ? 9 : weighted);
  }, 0);
  return digits.join('') + String((10 - (sum % 10)) % 10);
}
