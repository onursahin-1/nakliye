/** Test yardımcısı: fetch'i "METOT yol" anahtarına göre sahte yanıtlarla değiştirir. */
export type FakeResponse = { status: number; body?: unknown; headers?: Record<string, string> };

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
      // İkili yanıt (belge dosyası) için: gövde metni bayt olarak döner, başlıklar küçük harfle aranır.
      arrayBuffer: () => Promise.resolve(new TextEncoder().encode(toText(response.body)).buffer),
      headers: { get: (name: string) => response.headers?.[name.toLowerCase()] ?? null },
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

/** İlan formu için küçük il/ilçe listesi (UC-02). */
export function samplePlaces() {
  const district = (id: number, name: string, provinceCode: number, provinceName: string, latitude: number, longitude: number, region: string) => ({
    id,
    name,
    provinceCode,
    provinceName,
    latitude,
    longitude,
    region,
  });
  return [
    { code: 6, name: 'Ankara', districts: [district(601, 'Akyurt', 6, 'Ankara', 40.13, 33.08, 'centralAnatolia'), district(622, 'Sincan', 6, 'Ankara', 39.9659, 32.5627, 'centralAnatolia')] },
    { code: 16, name: 'Bursa', districts: [district(1612, 'Nilüfer', 16, 'Bursa', 40.2156, 28.9408, 'marmara')] },
    { code: 34, name: 'İstanbul', districts: [district(3401, 'Adalar', 34, 'İstanbul', 40.87, 29.09, 'marmara')] },
  ];
}

export function sampleQuote(overrides: Record<string, unknown> = {}) {
  return {
    straightKm: 306.4,
    roadKm: 383,
    distanceMethod: 'straightLine',
    minTransitHours: 6,
    price: { low: 14650, high: 19820, ratePerKm: 45 },
    platformFeeRate: 0.03,
    split: null,
    belowSuggested: false,
    ...overrides,
  };
}

export function sampleListing(overrides: Record<string, unknown> = {}) {
  const stop = (province: string, district: string, from: string, to: string) => ({
    province,
    district,
    region: 'marmara',
    address: 'OSB 1. Cadde 12',
    latitude: 40.2,
    longitude: 29,
    from,
    to,
  });
  return {
    id: 'listing-1',
    status: 'published',
    pickup: stop('Bursa', 'Nilüfer', '2026-10-29T05:00:00Z', '2026-10-29T09:00:00Z'),
    delivery: stop('Ankara', 'Sincan', '2026-10-30T05:00:00Z', '2026-10-30T14:00:00Z'),
    cargoType: 'dryFood',
    weightTons: 18,
    palletCount: 33,
    requiredTrailer: 'curtainsider',
    adrClass: null,
    distanceKm: 383,
    freight: 18500,
    platformFee: 555,
    driverPayout: 17945,
    createdAt: '2026-10-27T10:00:00Z',
    revisedAt: null,
    cancelReason: null,
    ...overrides,
  };
}

/** Yük pazarında bir ilan (UC-03): Nilüfer → Sincan, şoföre 17.945 TL. */
export function sampleMarketListing(overrides: Record<string, unknown> = {}) {
  const stop = (province: string, district: string, region: string, latitude: number, longitude: number, from: string, to: string) => ({
    province,
    district,
    region,
    latitude,
    longitude,
    from,
    to,
  });
  return {
    id: 'market-1',
    pickup: stop('Bursa', 'Nilüfer', 'marmara', 40.22, 28.94, '2026-10-28T05:00:00Z', '2026-10-28T09:00:00Z'),
    delivery: stop('Ankara', 'Sincan', 'centralAnatolia', 39.97, 32.56, '2026-10-29T05:00:00Z', '2026-10-29T14:00:00Z'),
    cargoType: 'dryFood',
    weightTons: 18,
    palletCount: 33,
    requiredTrailer: 'curtainsider',
    adrClass: null,
    distanceKm: 383,
    freight: 18500,
    platformFee: 555,
    driverPayout: 17945,
    payoutPerKm: 46.85,
    distanceToPickupKm: 6.2,
    companyName: 'Kuzey Lojistik Ltd. Şti.',
    fits: true,
    unmet: [],
    createdAt: '2026-10-27T10:00:00Z',
    shipperRating: null,
    shipperRatingCount: 0,
    shipperId: 'shipper-1',
    ...overrides,
  };
}

export function sampleMarketDetail(overrides: Record<string, unknown> = {}) {
  return {
    listing: sampleMarketListing(),
    minTransitHours: 6,
    platformFeeRate: 0.03,
    checks: [
      { rule: 'trailer', ok: true },
      { rule: 'capacity', ok: true },
      { rule: 'cargoType', ok: true },
      { rule: 'regions', ok: true },
      { rule: 'distance', ok: true },
    ],
    driver: {
      trailer: 'curtainsider',
      capacityTons: 26,
      cargoTypes: ['dryFood', 'generalPallet'],
      adrClasses: [],
      adrDocumentValid: false,
      regions: ['marmara', 'centralAnatolia'],
      maxDistanceKm: 1000,
    },
    returnLoads: [
      sampleMarketListing({
        id: 'market-2',
        pickup: { province: 'Ankara', district: 'Etimesgut', region: 'centralAnatolia', latitude: 39.95, longitude: 32.67, from: '2026-10-30T06:00:00Z', to: '2026-10-30T11:00:00Z' },
        delivery: { province: 'Bursa', district: 'Osmangazi', region: 'marmara', latitude: 40.19, longitude: 29.06, from: '2026-10-31T06:00:00Z', to: '2026-10-31T11:00:00Z' },
        driverPayout: 14550,
      }),
    ],
    ...overrides,
  };
}
