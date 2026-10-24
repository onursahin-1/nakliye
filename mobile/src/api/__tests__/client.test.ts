import { ApiError, apiRequest } from '@/api/client';
import { mockApi, problem } from '@/test/fetchMock';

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

  it('reports network failures', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed')) as unknown as typeof fetch;

    const error = await apiRequest('/me').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 0, code: 'network' });
  });

  it('returns undefined for empty successful responses', async () => {
    mockApi({ 'POST /auth/logout': { status: 204 } });

    await expect(apiRequest('/auth/logout', { method: 'POST', body: {} })).resolves.toBeUndefined();
  });
});
