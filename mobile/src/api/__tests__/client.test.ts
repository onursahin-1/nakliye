import { API_URL, ApiError, apiRequest, resolveApiUrl } from '@/api/client';
import { mockApi, problem } from '@/test/fetchMock';

describe('resolveApiUrl', () => {
  it('prefers the address from .env', () => {
    expect(resolveApiUrl('https://api.nakliye.dev/', '192.168.1.20:8081')).toBe('https://api.nakliye.dev');
  });

  it('uses the computer running Expo when .env is empty', () => {
    expect(resolveApiUrl(undefined, '192.168.1.20:8081')).toBe('http://192.168.1.20:8080');
    expect(resolveApiUrl('', '192.168.1.20:8081')).toBe('http://192.168.1.20:8080');
  });

  it('falls back to localhost without a dev server', () => {
    expect(resolveApiUrl(undefined, undefined)).toBe('http://localhost:8080');
  });
});

describe('apiRequest', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends JSON with the bearer token and parses the response', async () => {
    const fetchMock = mockApi({ 'POST /auth/otp': { status: 200, body: { ok: true } } });

    const result = await apiRequest<{ ok: boolean }>('/auth/otp', { method: 'POST', body: { phone: 'x' }, token: 't' });

    expect(result).toEqual({ ok: true });
    const init = fetchMock.mock.calls[0][1] as unknown as { headers: Record<string, string>; body: string };
    expect(init.headers.Authorization).toBe('Bearer t');
    expect(JSON.parse(init.body)).toEqual({ phone: 'x' });
  });

  it('turns ProblemDetails into ApiError with code and retry time', async () => {
    mockApi({ 'POST /auth/otp/verify': problem(423, 'locked', 'Kilitlendi.', '2026-11-10T09:10:00Z') });

    const error = await apiRequest('/auth/otp/verify', { method: 'POST', body: {} }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 423, code: 'locked', message: 'Kilitlendi.' });
    expect((error as ApiError).retryAt?.toISOString()).toBe('2026-11-10T09:10:00.000Z');
  });

  it('uses a readable message when the body is not ProblemDetails', async () => {
    mockApi({ 'POST /auth/otp': { status: 429, body: '' } });

    const error = await apiRequest('/auth/otp', { method: 'POST', body: {} }).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 429, code: 'too_many_requests' });
  });

  it('says the server may be outdated when an endpoint is missing', async () => {
    mockApi({ 'GET /me/listings': { status: 404, body: '' } });

    const error = await apiRequest('/me/listings').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 404, message: 'Sunucu bu isteği tanımıyor; sunucu güncel olmayabilir.' });
  });

  it('reports network failures', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as unknown as typeof fetch;

    const error = await apiRequest('/me').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 0, code: 'network' });
    expect((error as ApiError).message).toContain(API_URL);
  });

  it('returns undefined for empty successful responses', async () => {
    mockApi({ 'POST /auth/logout': { status: 204 } });

    await expect(apiRequest('/auth/logout', { method: 'POST', body: {} })).resolves.toBeUndefined();
  });
});
