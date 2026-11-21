import { cleanup, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import IndexRoute from '@/app/index';
import IsRoute from '@/app/is/[id]';
import TaleplerimRoute from '@/app/taleplerim';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession, sampleUser } from '@/test/fetchMock';
import { sampleJob, sampleMyRequest } from '@/test/matchingSamples';

/**
 * Bu iki rota UC-04'te ekranlarıyla birlikte yazılmış ama repoya eklenmemişti: "İşi aç" ve "Taleplerim"
 * eşleşmeyen rotaya düşüyordu. Testler, rotaların uygulamada gerçekten açıldığını doğrular.
 */
const routes = {
  _layout: RootLayout,
  index: IndexRoute,
  'is/[id]': IsRoute,
  taleplerim: TaleplerimRoute,
};
const initial = useAuthStore.getState();
const activeDriver = { ...sampleUser, status: 'active' as const, fullName: 'Mehmet Demir' };

function signedIn(extra: Parameters<typeof mockApi>[0]) {
  return mockApi({
    'POST /auth/refresh': { status: 200, body: { ...sampleSession(), user: activeDriver } },
    'GET /me': { status: 200, body: activeDriver },
    'GET /health/ready': { status: 200, body: 'Healthy' },
    ...extra,
  });
}

describe('iş ve talep rotaları', () => {
  afterEach(async () => {
    await cleanup();
    await tokenStorage.clear();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
  });

  it('opens a job at /is/[id]', async () => {
    await tokenStorage.setRefreshToken('refresh-0');
    signedIn({ 'GET /jobs/job-1': { status: 200, body: sampleJob() }, 'GET /users/shipper-1/ratings': { status: 404, body: {} } });

    await renderRouter(routes, { initialUrl: '/is/job-1' });

    expect(await screen.findByText('Bursa → Ankara')).toBeTruthy();
    expect(screen).toHavePathname('/is/job-1');
  });

  it('opens the driver requests at /taleplerim', async () => {
    await tokenStorage.setRefreshToken('refresh-0');
    signedIn({ 'GET /me/requests': { status: 200, body: [sampleMyRequest()] } });

    await renderRouter(routes, { initialUrl: '/taleplerim' });

    expect(await screen.findByText('Taleplerim')).toBeTruthy();
    expect(screen).toHavePathname('/taleplerim');
  });
});
