import { chromium } from '@playwright/test';
import { makeApi } from './mock.mjs';
const [, , base, tag, role] = process.argv;
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', geolocation: { latitude: 40.215, longitude: 28.94 }, permissions: ['geolocation'] });
const page = await ctx.newPage();
const api = makeApi(role);
await page.route('http://localhost:8080/**', api.handle);
page.on('request', (r) => { if (!r.url().includes(':809')) console.log('istek', r.method(), r.url()); });
page.on('console', (m) => { if (m.type() === 'error') console.log('konsol', m.text().slice(0, 150)); });
const shot = async (name) => { await page.waitForTimeout(1200); await page.screenshot({ path: `/tmp/shots/${tag}-${name}.png` }); console.log('çekildi', name); };
await page.goto(base, { waitUntil: 'networkidle' }); await shot('1-giris');
await page.getByLabel('Cep telefonu').click();
await page.getByLabel('Cep telefonu').pressSequentially('5321234567', { delay: 30 });
await page.getByRole('button', { name: /Kodu gönder/ }).click();
await page.getByLabel('Doğrulama kodu').waitFor();
await page.getByLabel('Doğrulama kodu').pressSequentially('123456', { delay: 30 });
const v = page.getByRole('button', { name: 'Doğrula' }); if (await v.isEnabled().catch(() => false)) await v.click().catch(() => {});
await shot('2-ana-sayfa');
const step = async (name, fn) => { try { await fn(); await shot(name); } catch (e) { console.log('atlandı', name, String(e.message).split('\n')[0].slice(0, 90)); } };
const btn = (n) => page.getByRole('button', { name: n }).filter({ visible: true }).first();
if (role === 'driver') {
  await step('3-yuk-pazari', async () => { await btn(/^Yük ara/).click(); await page.waitForTimeout(1500); });
  await step('4-ilan-detayi', async () => { await btn(/Nilüfer → Sincan/).click(); });
  await step('5-taleplerim', async () => { await page.goBack(); await page.goBack(); await btn(/^Taleplerim/).click(); });
  await step('6-is-ekrani', async () => { await btn('Bursa → Ankara').click(); });
  await step('7-mesajlar', async () => { await btn('Mesajlar').click(); });
  await step('8-profil', async () => { await page.goBack(); await btn(/Elif Arslan/).click(); });
  await step('9-bildirimler', async () => { await page.goBack(); await page.goBack(); await page.goBack(); await btn(/^Bildirimler/).click(); });
} else {
  await step('3-ilan-detayi', async () => { await btn('Bursa → Ankara ilanını aç').click(); });
  await step('4-uygun-soforler', async () => { await btn('Uygun şoförleri gör ve teklif gönder').click(); });
}

console.log('eşleşmeyen:', [...api.unmatched].join(', '));
console.log('butonlar:', (await page.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').slice(0, 40)).join(' | '));
await browser.close();
