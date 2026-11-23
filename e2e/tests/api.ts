import { readFileSync } from 'node:fs';
import path from 'node:path';

import { type APIRequestContext, expect, request } from '@playwright/test';

/**
 * TC-50'de işveren ve yönetici adımları API'den atılır; şoför uygulamayı ekrandan kullanır.
 * Sunucu geliştirme modunda çalışır: doğrulama kodu /auth/otp yanıtında döner (Auth:ExposeOtpInResponse).
 */
export const API_URL = process.env.API_URL ?? 'http://localhost:8080';
export const ADMIN_PHONE = process.env.ADMIN_PHONE ?? '+905550000000';

const PDF = Buffer.from('%PDF-1.7 vergi levhası');

export function fixture(name: string): Buffer {
  return readFileSync(path.join(__dirname, '..', 'fixtures', name));
}

/** 532 ile başlayan rastgele cep numarası; ulusal biçim ekrana yazılır, E.164 API'ye gider. */
export function randomPhone(): { national: string; e164: string } {
  const rest = String(Math.floor(1_000_000 + Math.random() * 8_999_999));
  const national = `532${rest}`;
  return { national, e164: `+90${national}` };
}

export async function json<T = Record<string, unknown>>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  const text = await response.text();
  expect(response.ok(), `${response.status()} ${response.url()}: ${text}`).toBeTruthy();
  return (text ? JSON.parse(text) : {}) as T;
}

export class Api {
  private constructor(
    readonly http: APIRequestContext,
    readonly userId: string | null,
    /** Ulusal biçim (532…); ekrandan giriş için. */
    readonly phone: string | null = null,
  ) {}

  static async anonymous(): Promise<APIRequestContext> {
    return request.newContext({ baseURL: API_URL });
  }

  static async withToken(token: string, userId: string | null = null, phone: string | null = null): Promise<Api> {
    const http = await request.newContext({ baseURL: API_URL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
    return new Api(http, userId, phone);
  }

  /** UC-07: kod iste, doğrula, rolle kaydol. */
  static async signUp(role: 'shipper' | 'driver'): Promise<Api> {
    const http = await Api.anonymous();
    const { e164: phone, national } = randomPhone();
    const otp = await json<{ devCode: string }>(await http.post('/auth/otp', { data: { phone } }));
    const verified = await json<{ registrationToken: string }>(await http.post('/auth/otp/verify', { data: { phone, code: otp.devCode } }));
    const session = await json<{ accessToken: string; user: { id: string } }>(
      await http.post('/auth/register', { data: { registrationToken: verified.registrationToken, role } }),
    );
    await http.dispose();
    return Api.withToken(session.accessToken, session.user.id, national);
  }

  static async signInAdmin(): Promise<Api> {
    const http = await Api.anonymous();
    const otp = await json<{ devCode: string }>(await http.post('/auth/otp', { data: { phone: ADMIN_PHONE } }));
    const session = await json<{ accessToken: string }>(await http.post('/admin/auth/otp/verify', { data: { phone: ADMIN_PHONE, code: otp.devCode } }));
    await http.dispose();
    return Api.withToken(session.accessToken);
  }

  /** UC-07 + UC-08: işveren başvurusu (VKN, vergi levhası) ve yönetici onayı. */
  static async activeShipper(admin: Api): Promise<Api> {
    const shipper = await Api.signUp('shipper');
    await json(await shipper.http.put('/me/profile', { data: { fullName: 'Elif Arslan', companyName: 'Kuzey Lojistik Ltd. Şti.', taxNumber: randomTaxNumber() } }));
    await json(
      await shipper.http.post('/me/documents/taxCertificate', {
        multipart: { files: { name: 'levha.pdf', mimeType: 'application/pdf', buffer: PDF } },
      }),
    );
    await json(await shipper.http.post('/me/submit'));
    await admin.decide(shipper.userId!, ['taxCertificate']);
    return shipper;
  }

  /** UC-07 + UC-08 + FR-05: onaylı şoför; tenteli dorse, kuru gıda ve paletli yük, Marmara ve İç Anadolu. */
  static async activeDriver(admin: Api, fullName = 'Mehmet Demir'): Promise<Api> {
    const driver = await Api.submittedDriver(fullName);
    await admin.decide(driver.userId!, ['driverLicense', 'src']);
    await driver.setPreferences();
    return driver;
  }

  /** UC-07: başvurusu gönderilmiş, yönetici kararı bekleyen şoför. */
  static async submittedDriver(fullName: string): Promise<Api> {
    const driver = await Api.signUp('driver');
    await json(await driver.http.put('/me/profile', { data: { fullName } }));
    const nextYear = `${new Date().getFullYear() + 1}-08-12`;
    const documentForm = (...names: string[]) => {
      const form = new FormData();
      form.append('validUntil', nextYear);
      for (const name of names) form.append('files', new Blob([new Uint8Array(fixture('belge.jpg'))], { type: 'image/jpeg' }), name);
      return form;
    };
    await json(await driver.http.post('/me/documents/driverLicense', { multipart: documentForm('on.jpg', 'arka.jpg') }));
    await json(await driver.http.post('/me/documents/src', { multipart: documentForm('src.jpg') }));
    await json(await driver.http.post('/me/submit'));
    return driver;
  }

  async setPreferences(): Promise<void> {
    await json(
      await this.http.put('/me/preferences', {
        data: {
          vehicle: { plate: `16 MK ${1000 + Math.floor(Math.random() * 8999)}`, trailerType: 'curtainsider', capacityTons: 26 },
          adrClasses: [],
          cargoTypes: ['dryFood', 'generalPallet'],
          regions: ['marmara', 'centralAnatolia'],
          maxDistanceKm: 1000,
        },
      }),
    );
  }

  async requestListing(listingId: string): Promise<string> {
    return (await json<{ id: string }>(await this.http.post(`/market/listings/${listingId}/requests`))).id;
  }

  /** UC-05/UC-12: şoförün teslimat adımları API'den. */
  async drive(jobId: string, until: 'arrived' | 'loaded' | 'inTransit' | 'delivered'): Promise<void> {
    const photo = { photo: { name: 'yuk.jpg', mimeType: 'image/jpeg', buffer: fixture('yuk.jpg') } };
    const steps: [string, () => Promise<unknown>][] = [
      ['arrived', async () => json(await this.http.post(`/jobs/${jobId}/arrived`))],
      ['loaded', async () => json(await this.http.post(`/jobs/${jobId}/loaded`, { multipart: photo }))],
      ['inTransit', async () => json(await this.http.post(`/jobs/${jobId}/in-transit`))],
      ['delivered', async () => json(await this.http.post(`/jobs/${jobId}/delivered`, { multipart: photo }))],
    ];
    for (const [name, step] of steps) {
      await step();
      if (name === until) return;
    }
  }

  async decide(userId: string, approve: string[]): Promise<void> {
    await json(await this.http.post(`/admin/applications/${userId}/decision`, { data: { decisions: approve.map((type) => ({ type, approve: true })) } }));
  }

  /** Bursa Nilüfer → Ankara Sincan, yarın 08:00 yükleme; entegrasyon testlerindeki ilanla aynı. */
  async publishListing(): Promise<{ id: string; nilufer: Place }> {
    const places = await json<Province[]>(await this.http.get('/places'));
    const nilufer = district(places, 'Bursa', 'Nilüfer');
    const sincan = district(places, 'Ankara', 'Sincan');
    const pickup = tomorrowAt(8);
    const created = await json<{ listing: { id: string } }>(
      await this.http.post('/listings', {
        data: {
          pickup: { districtId: nilufer.id, address: 'Nilüfer OSB, Kayapa Cd. 12', pin: null, from: iso(pickup, 0), to: iso(pickup, 4) },
          delivery: { districtId: sincan.id, address: 'Sincan 1. OSB, Ahi Evran Cd. 5', pin: null, from: iso(pickup, 21), to: iso(pickup, 30) },
          cargo: { cargoType: 'dryFood', weightTons: 18, palletCount: 33, requiredTrailer: 'curtainsider', adrClass: null },
          freight: 18_500,
        },
      }),
    );
    return { id: created.listing.id, nilufer };
  }
}

export type Place = { id: number; name: string; latitude: number; longitude: number };
type Province = { name: string; districts: Place[] };

function district(provinces: Province[], province: string, name: string): Place {
  const found = provinces.find((p) => p.name === province)?.districts.find((d) => d.name === name);
  if (!found) throw new Error(`${province} ${name} bulunamadı`);
  return found;
}

/** Yarın verilen saatte (Türkiye saati, +03:00). */
function tomorrowAt(hour: number): Date {
  const now = new Date();
  const turkey = new Date(now.getTime() + 3 * 3_600_000);
  return new Date(Date.UTC(turkey.getUTCFullYear(), turkey.getUTCMonth(), turkey.getUTCDate() + 1, hour - 3, 0, 0));
}

function iso(start: Date, plusHours: number): string {
  return new Date(start.getTime() + plusHours * 3_600_000).toISOString();
}

/** Geçerli 10 haneli VKN (son hane kontrol basamağı). */
function randomTaxNumber(): string {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  let sum = 0;
  digits.forEach((digit, index) => {
    const tmp = (digit + 9 - index) % 10;
    let value = (tmp * 2 ** (9 - index)) % 9;
    if (tmp !== 0 && value === 0) value = 9;
    sum += value;
  });
  return digits.join('') + String((10 - (sum % 10)) % 10);
}
