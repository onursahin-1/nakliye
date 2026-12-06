import { act, cleanup, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '@/app/_layout';
import GirisRoute from '@/app/giris';
import IndexRoute from '@/app/index';
import KodRoute from '@/app/kod';
import BasvuruRoute from '@/app/basvuru';
import BelgelerRoute from '@/app/belgeler';
import RolRoute from '@/app/rol';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';

const routes = {
  _layout: RootLayout,
  index: IndexRoute,
  giris: GirisRoute,
  kod: KodRoute,
  rol: RolRoute,
  belgeler: BelgelerRoute,
  basvuru: BasvuruRoute,
};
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

    expect(await screen.findByText('Belgelerini tamamla')).toBeTruthy();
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

  it('continues to the documents screen right after registration', async () => {
    mockApi({
      'GET /me': { status: 200, body: sampleUser },
      'GET /health/ready': { status: 200, body: 'Healthy' },
      'GET /me/onboarding': { status: 200, body: sampleOnboarding() },
    });
    await renderRouter(routes, { initialUrl: '/giris' });
    await screen.findByText('Telefon numaran');

    await act(async () => {
      useAuthStore.getState().setJustRegistered(true);
      await useAuthStore.getState().setSession(sampleSession());
    });

    expect(await screen.findByText('Kimlik ve belgelerin')).toBeTruthy();
    expect(screen).toHavePathname('/belgeler');
    expect(useAuthStore.getState().justRegistered).toBe(false);
  });

  it('does not show the previous account after switching from a driver to a shipper', async () => {
    const driver = { ...sampleUser, status: 'active' as const, fullName: 'Ali Şoför' };
    const shipper = { ...sampleUser, id: '6f1c2c1e-0000-4000-8000-000000000002', role: 'shipper' as const, status: 'active' as const, fullName: 'Ayşe İşveren' };
    mockApi({
      'GET /me': [
        { status: 200, body: driver },
        { status: 200, body: shipper },
      ],
      'GET /health/ready': { status: 200, body: 'Healthy' },
      'GET /me/listings': { status: 200, body: [] },
      'GET /me/jobs': { status: 200, body: [] },
      'POST /auth/logout': { status: 204 },
    });
    await renderRouter(routes, { initialUrl: '/giris' });
    await screen.findByText('Telefon numaran');

    await act(() => useAuthStore.getState().setSession({ ...sampleSession('d'), user: driver }));
    expect(await screen.findByText('Sana yakın')).toBeTruthy();

    await act(() => useAuthStore.getState().signOut());
    await screen.findByText('Telefon numaran');
    await act(() => useAuthStore.getState().setSession({ ...sampleSession('s'), user: shipper }));

    expect(await screen.findByText('İLANLARIM')).toBeTruthy();
    expect(screen.queryByText('Sana yakın')).toBeNull();
    expect(useAuthStore.getState().user?.role).toBe('shipper');
  });
});
