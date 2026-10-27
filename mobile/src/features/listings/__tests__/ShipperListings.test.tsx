import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { HomeScreen } from '@/features/home/HomeScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleListing, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();
const shipper = { ...sampleUser, role: 'shipper' as const };

async function open(user: object, listings: object[] = []) {
  await useAuthStore.getState().setSession(sampleSession());
  mockApi({
    'GET /me': { status: 200, body: user },
    'GET /health/ready': { status: 200, body: 'Healthy' },
    'GET /me/listings': { status: 200, body: listings },
  });
  await renderWithQuery(<HomeScreen />);
}

describe('İşveren ana ekranı (UC-02)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('lists the active shipper’s listings and opens a new one', async () => {
    await open({ ...shipper, status: 'active' }, [sampleListing()]);

    expect(await screen.findByText('Bursa → Ankara')).toBeTruthy();
    expect(screen.getByText('Yayında')).toBeTruthy();
    expect(screen.getByText('₺18.500')).toBeTruthy();
    expect(screen.getByText('Yükleme Per 29 Eki 08:00–12:00 · ~383 km')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Yeni ilan oluştur' }));
    expect(router.push).toHaveBeenCalledWith('/yeni-ilan');

    await fireEvent.press(screen.getByRole('button', { name: 'Bursa → Ankara ilanını aç' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ilan/[id]', params: { id: 'listing-1' } });
  });

  it('shows an empty state when there are no listings', async () => {
    await open({ ...shipper, status: 'active' });

    expect(await screen.findByText(/Henüz ilanın yok/)).toBeTruthy();
  });

  it('keeps the button closed until the company is approved', async () => {
    await open({ ...shipper, submittedAt: '2026-10-26T10:00:00Z' });

    expect(await screen.findByText('Hesabın onaylanınca ilan yayınlayabilirsin.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yeni ilan oluştur' })).toBeDisabled();
    expect(screen.queryByText('İLANLARIM')).toBeNull();
  });
});
