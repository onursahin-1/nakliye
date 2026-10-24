import { act, cleanup, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import GirisRoute from '@/app/giris';
import IndexRoute from '@/app/index';
import KodRoute from '@/app/kod';
import RolRoute from '@/app/rol';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession, sampleUser } from '@/test/fetchMock';

const routes = { _layout: RootLayout, index: IndexRoute, giris: GirisRoute, kod: KodRoute, rol: RolRoute };
const initial = useAuthStore.getState();

describe('oturuma göre yönlendirme', () => {
  afterEach(async () => {
    await cleanup();
    await tokenStorage.clear();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
  });

  it('opens the phone screen when there is no saved session', async () => {
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Telefon numaran')).toBeTruthy();
    expect(screen).toHavePathname('/giris');
  });

  it('opens the home screen when the saved session is still valid', async () => {
    await tokenStorage.setRefreshToken('refresh-0');
    mockApi({
      'POST /auth/refresh': { status: 200, body: sampleSession() },
      'GET /me': { status: 200, body: sampleUser },
      'GET /health/ready': { status: 200, body: 'Healthy' },
    });

    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Hesabın onay bekliyor')).toBeTruthy();
    expect(screen).toHavePathname('/');
  });

  it('closes the sign-in screens once a session is opened', async () => {
    mockApi({ 'GET /me': { status: 200, body: sampleUser }, 'GET /health/ready': { status: 200, body: 'Healthy' } });
    await renderRouter(routes, { initialUrl: '/giris' });
    await screen.findByText('Telefon numaran');

    await act(() => useAuthStore.getState().setSession(sampleSession()));

    expect(await screen.findByText('Hoş geldin')).toBeTruthy();
    expect(screen).toHavePathname('/');
  });
});
