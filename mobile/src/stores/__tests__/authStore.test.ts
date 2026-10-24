import * as SecureStore from 'expo-secure-store';

import { ApiError } from '@/api/client';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { useAuthStore, withAccessToken } from '@/stores/authStore';
import { mockApi, problem, sampleSession, sampleUser } from '@/test/fetchMock';

const initial = useAuthStore.getState();

describe('authStore', () => {
  afterEach(async () => {
    await tokenStorage.clear();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
  });

  it('keeps the refresh token in secure storage and the access token in memory', async () => {
    await useAuthStore.getState().setSession(sampleSession());

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('nakliye.refreshToken', 'refresh-1');
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', accessToken: 'access-1', user: sampleUser });
  });

  it('restores a saved session on startup', async () => {
    await tokenStorage.setRefreshToken('refresh-0');
    mockApi({ 'POST /auth/refresh': { status: 200, body: sampleSession('2') } });

    await useAuthStore.getState().restore();

    expect(useAuthStore.getState().status).toBe('signedIn');
    expect(await tokenStorage.getRefreshToken()).toBe('refresh-2');
  });

  it('signs out on startup when there is no saved session', async () => {
    await useAuthStore.getState().restore();

    expect(useAuthStore.getState().status).toBe('signedOut');
  });

  it('drops a rejected refresh token', async () => {
    await tokenStorage.setRefreshToken('stale');
    mockApi({
      'POST /auth/refresh': problem(401, 'unauthorized', 'Oturumun sona erdi.'),
      'POST /auth/logout': { status: 204 },
    });

    await useAuthStore.getState().restore();

    expect(useAuthStore.getState().status).toBe('signedOut');
    expect(await tokenStorage.getRefreshToken()).toBeNull();
  });

  it('keeps the refresh token when the server is unreachable', async () => {
    await tokenStorage.setRefreshToken('saved');
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError('offline')) as unknown as typeof fetch;

    await useAuthStore.getState().restore();

    expect(useAuthStore.getState().status).toBe('signedOut');
    expect(await tokenStorage.getRefreshToken()).toBe('saved');
  });

  it('retries once with a refreshed token after a 401', async () => {
    await useAuthStore.getState().setSession(sampleSession('1'));
    const fetchMock = mockApi({ 'POST /auth/refresh': { status: 200, body: sampleSession('2') } });
    const call = jest
      .fn<Promise<string>, [string]>()
      .mockRejectedValueOnce(new ApiError(401, 'expired', 'unauthorized'))
      .mockResolvedValueOnce('ok');

    await expect(withAccessToken(call)).resolves.toBe('ok');

    expect(call).toHaveBeenNthCalledWith(1, 'access-1');
    expect(call).toHaveBeenNthCalledWith(2, 'access-2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shares one refresh request between parallel calls', async () => {
    await tokenStorage.setRefreshToken('refresh-1');
    const fetchMock = mockApi({ 'POST /auth/refresh': { status: 200, body: sampleSession('2') } });

    const [a, b] = await Promise.all([useAuthStore.getState().refresh(), useAuthStore.getState().refresh()]);

    expect(a).toBe('access-2');
    expect(b).toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails with 401 when there is no session to refresh', async () => {
    await expect(withAccessToken(() => Promise.resolve('never'))).rejects.toMatchObject({ status: 401 });
  });

  it('revokes the refresh token on sign out', async () => {
    await useAuthStore.getState().setSession(sampleSession());
    const fetchMock = mockApi({ 'POST /auth/logout': { status: 204 } });

    await useAuthStore.getState().signOut();

    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', accessToken: null, user: null });
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body)).toEqual({ refreshToken: 'refresh-1' });
  });
});
