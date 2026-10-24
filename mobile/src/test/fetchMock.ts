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

  const fetchMock = jest.fn((url: string, init?: { method?: string; body?: string }) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    const route = queues.get(key);
    if (!route) return Promise.reject(new Error(`Beklenmeyen istek: ${key}`));

    const handler = nextHandler(route);
    const response = typeof handler === 'function' ? handler(init?.body ? JSON.parse(init.body) : undefined) : handler;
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
};

export function sampleSession(suffix = '1') {
  return {
    accessToken: `access-${suffix}`,
    accessTokenExpiresAt: '2026-11-10T09:15:00Z',
    refreshToken: `refresh-${suffix}`,
    user: sampleUser,
  };
}

export function problem(status: number, code: string, detail: string, retryAt?: string): FakeResponse {
  return { status, body: { status, code, detail, retryAt } };
}
