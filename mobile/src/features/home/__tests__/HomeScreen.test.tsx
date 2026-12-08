import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { HomeScreen, accountLinks } from '@/features/home/HomeScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

const initial = useAuthStore.getState();

async function signIn() {
  await useAuthStore.getState().setSession(sampleSession());
}

describe('HomeScreen', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
  });

  it('shows the account waiting for approval and server health', async () => {
    mockApi({ 'GET /me': { status: 200, body: sampleUser }, 'GET /health/ready': { status: 200, body: 'Healthy' } });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(screen.getByText('Belgelerini tamamla')).toBeTruthy();
    expect(screen.getByText('Şoför · +90 532 123 45 67')).toBeTruthy();
    expect(await screen.findByText('Sunucu ve veritabanı hazır')).toBeTruthy();
  });

  it('picks up an approval made in the admin panel', async () => {
    mockApi({
      'GET /me': { status: 200, body: { ...sampleUser, status: 'active' } },
      'GET /health/ready': { status: 200, body: 'Healthy' },
    });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Hesabın aktif')).toBeTruthy();
  });

  it('tells a not-ready server apart from an unreachable one', async () => {
    mockApi({ 'GET /me': { status: 200, body: sampleUser }, 'GET /health/ready': { status: 503, body: 'Unhealthy' } });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Sunucu açık, veritabanı veya dosya deposu hazır değil')).toBeTruthy();
  });

  it('shows an error when the server is unreachable', async () => {
    mockApi({ 'GET /me': { status: 200, body: sampleUser } });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Sunucuya ulaşılamıyor')).toBeTruthy();
  });

  it('shows an active account as a small label instead of a card', async () => {
    mockApi({
      'GET /me': { status: 200, body: { ...sampleUser, status: 'active' } },
      'GET /health/ready': { status: 200, body: 'Healthy' },
    });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Hesabın aktif')).toBeTruthy();
    expect(screen.queryByText('İlanlara göz atabilir ve iş alabilirsin.')).toBeNull();
  });

  it('signs out', async () => {
    mockApi({
      'GET /me': { status: 200, body: sampleUser },
      'GET /health/ready': { status: 200, body: 'Healthy' },
      'POST /auth/logout': { status: 204 },
    });
    await signIn();
    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));

    await waitFor(() => expect(useAuthStore.getState().status).toBe('signedOut'));
  });

  it('offers preferences to drivers and the documents page to active accounts', () => {
    const labels = (user: typeof sampleUser | Record<string, unknown>) =>
      accountLinks({ ...sampleUser, ...user } as typeof sampleUser).map((link) => link.label);

    expect(labels({})).toEqual(['Yük tercihlerim']);
    expect(labels({ status: 'active' })).toEqual(['Yük tercihlerim', 'Belgelerim']);
    expect(labels({ role: 'shipper', status: 'active' })).toEqual(['Belgelerim']);
    expect(labels({ status: 'suspended' })).toEqual([]);
  });
});
