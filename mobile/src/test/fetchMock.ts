/** Test yardımcısı: fetch'i "METOT yol" anahtarına göre sahte yanıtlarla değiştirir. */
export type FakeResponse = { status: number; body?: unknown };

type Handler = FakeResponse | ((body: unknown) => FakeResponse);

type Queue = Handler | Handler[];

/** Sıralı yanıt listesinde son yanıt tekrar tekrar döner. */
function nextHandler(route: Queue): Handler {
  if (!Array.isArray(route)) return route;
  return route.length > 1 ? route.shift()! : route[0];
}

function toText(body: unknown): string {
  if (body === undefined) return '';
  return typeof body === 'string' ? body : JSON.stringify(body);
}

export function mockApi(routes: Record<string, Queue>) {
  const queues = new Map(Object.entries(routes).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]));

  const fetchMock = jest.fn((url: string, init?: { method?: string; body?: unknown }) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    const route = queues.get(key);
    if (!route) return Promise.reject(new Error(`Beklenmeyen istek: ${key}`));

    const handler = nextHandler(route);
    // JSON gövde çözülür; form (dosya yükleme) olduğu gibi verilir.
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    const response = typeof handler === 'function' ? handler(body) : handler;
    return Promise.resolve({
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      statusText: '',
      text: () => Promise.resolve(toText(response.body)),
    });
  });

  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

export const sampleUser = {
  id: '6f1c2c1e-0000-4000-8000-000000000001',
  phone: '+905321234567',
  role: 'driver' as const,
  status: 'pendingApproval' as const,
  fullName: null,
  submittedAt: null,
};

export function sampleSession(suffix = '1') {
  return {
    accessToken: `access-${suffix}`,
    accessTokenExpiresAt: '2026-11-10T09:15:00Z',
    refreshToken: `refresh-${suffix}`,
    user: sampleUser,
  };
}

/** Belge ekranı için örnek sunucu yanıtı. */
export function sampleOnboarding(overrides: Record<string, unknown> = {}) {
  return {
    user: { ...sampleUser },
    company: null,
    documents: [
      { type: 'driverLicense', required: true, minFiles: 2, maxFiles: 2, asksValidity: true, validityRequired: true, current: null, canUpload: true },
      { type: 'src', required: true, minFiles: 1, maxFiles: 2, asksValidity: true, validityRequired: false, current: null, canUpload: true },
      { type: 'adr', required: false, minFiles: 1, maxFiles: 2, asksValidity: true, validityRequired: true, current: null, canUpload: true },
    ],
    canEdit: true,
    canSubmit: false,
    missing: ['fullName', 'driverLicense', 'src'],
    ...overrides,
  };
}

export function sampleDocument(type: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `doc-${type}`,
    type,
    status: 'pending',
    validUntil: '2031-08-12',
    fileCount: type === 'driverLicense' ? 2 : 1,
    uploadedAt: '2026-10-25T10:00:00Z',
    rejectionReason: null,
    ...overrides,
  };
}

export function problem(status: number, code: string, detail: string, retryAt?: string): FakeResponse {
  return { status, body: { status, code, detail, retryAt } };
}

const BOX = ['generalPallet', 'dryFood', 'fragile', 'highValue'];

/** Yük tercihleri ekranı için örnek sunucu yanıtı (UC-01). */
export function samplePreferences(overrides: Record<string, unknown> = {}) {
  return {
    vehicle: { plate: '16MK482', trailerType: 'curtainsider', capacityTons: 26 },
    adrClasses: [],
    cargoTypes: ['generalPallet', 'dryFood', 'fragile'],
    regions: ['marmara', 'centralAnatolia'],
    maxDistanceKm: 1000,
    adrDocument: { state: 'none', validUntil: null },
    compatibility: [
      { trailerType: 'curtainsider', cargoTypes: BOX },
      { trailerType: 'boxTrailer', cargoTypes: BOX },
      { trailerType: 'reefer', cargoTypes: [...BOX, 'coldChain'] },
      { trailerType: 'tanker', cargoTypes: ['liquidBulk'] },
      { trailerType: 'flatbed', cargoTypes: ['generalPallet', 'oversize'] },
      { trailerType: 'lowbed', cargoTypes: ['oversize'] },
    ],
    ...overrides,
  };
}
