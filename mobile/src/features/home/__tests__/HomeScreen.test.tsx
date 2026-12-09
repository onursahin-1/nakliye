import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AccountScreen, accountLinks } from '@/features/home/AccountScreen';
import { HomeScreen } from '@/features/home/HomeScreen';
import { activeJobOf, cityCode, firstName, initials, weekSummary, whenText } from '@/features/home/homeModel';
import type { Job } from '@/features/matching/api';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleMarketListing, samplePlaces, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

async function signIn() {
  await useAuthStore.getState().setSession(sampleSession());
}

describe('HomeScreen', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('shows the next step for an account waiting for approval', async () => {
    mockApi({ 'GET /me': { status: 200, body: sampleUser } });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(screen.getByText(/Hoş geldin/)).toBeTruthy();
    expect(screen.getByText('Belgelerini tamamla')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Belgelerini yükle' }));
    expect(router.push).toHaveBeenCalledWith('/belgeler');
  });

  it('shows nearby listings to an approved driver', async () => {
    mockApi({
      'GET /me': { status: 200, body: { ...sampleUser, status: 'active' } },
      'GET /me/jobs': { status: 200, body: [] },
      'GET /places': { status: 200, body: samplePlaces() },
      'GET /market/listings': { status: 200, body: { profileReady: true, items: [sampleMarketListing()], hiddenCount: 0 } },
    });
    await signIn();

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('1 yeni yük')).toBeTruthy();
    expect(screen.getByText('Bursa · 100 km içinde')).toBeTruthy();
    expect(screen.getByText('6,2 km yakında')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Bursa → Ankara/ }));
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/pazar/[id]' }));
  });

  it('offers the search and the requests in the tab bar only to an approved driver', async () => {
    mockApi({
      'GET /me': { status: 200, body: { ...sampleUser, status: 'active' } },
      'GET /me/jobs': { status: 200, body: [] },
      'GET /places': { status: 200, body: samplePlaces() },
      'GET /market/listings': { status: 200, body: { profileReady: true, items: [], hiddenCount: 0 } },
    });
    await signIn();
    useAuthStore.getState().setUser({ ...sampleUser, status: 'active' });

    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Yük ara' }));
    expect(router.push).toHaveBeenCalledWith('/pazar');
    await fireEvent.press(screen.getByRole('button', { name: 'Taleplerim' }));
    expect(router.push).toHaveBeenCalledWith('/taleplerim');
  });
});

describe('AccountScreen', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.restoreAllMocks();
  });

  it('shows who is signed in and the server health', async () => {
    mockApi({ 'GET /health/ready': { status: 200, body: 'Healthy' } });
    await signIn();

    await renderWithQuery(<AccountScreen />);

    expect(screen.getByText('Şoför · +90 532 123 45 67')).toBeTruthy();
    expect(screen.getByText('Belgelerini tamamla')).toBeTruthy();
    expect(await screen.findByText('Sunucu ve veritabanı hazır')).toBeTruthy();
  });

  it('tells a not-ready server apart from an unreachable one', async () => {
    mockApi({ 'GET /health/ready': { status: 503, body: 'Unhealthy' } });
    await signIn();

    await renderWithQuery(<AccountScreen />);

    expect(await screen.findByText('Sunucu açık, veritabanı veya dosya deposu hazır değil')).toBeTruthy();
  });

  it('shows an error when the server is unreachable', async () => {
    mockApi({});
    await signIn();

    await renderWithQuery(<AccountScreen />);

    expect(await screen.findByText('Sunucuya ulaşılamıyor')).toBeTruthy();
  });

  it('shows an active account', async () => {
    mockApi({ 'GET /health/ready': { status: 200, body: 'Healthy' } });
    await signIn();
    useAuthStore.getState().setUser({ ...sampleUser, status: 'active' });

    await renderWithQuery(<AccountScreen />);

    expect(screen.getByText('Hesabın aktif')).toBeTruthy();
  });

  it('signs out', async () => {
    mockApi({ 'GET /health/ready': { status: 200, body: 'Healthy' }, 'POST /auth/logout': { status: 204 } });
    await signIn();
    await renderWithQuery(<AccountScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));

    await waitFor(() => expect(useAuthStore.getState().status).toBe('signedOut'));
  });

  it('offers preferences to drivers and the documents page in every account stage', () => {
    const links = (user: typeof sampleUser | Record<string, unknown>) =>
      accountLinks({ ...sampleUser, ...user } as typeof sampleUser).map((link) => `${link.label} ${link.href}`);

    expect(links({})).toEqual(['Yük tercihlerim /tercihler', 'Belgelerim /belgeler']);
    expect(links({ submittedAt: '2026-10-25T10:00:00Z' })).toEqual(['Yük tercihlerim /tercihler', 'Belgelerim /basvuru']);
    expect(links({ status: 'rejected' })).toEqual(['Yük tercihlerim /tercihler', 'Belgelerim /basvuru']);
    expect(links({ status: 'active' })).toEqual(['Yük tercihlerim /tercihler', 'Belgelerim /belgelerim']);
    expect(links({ role: 'shipper', status: 'active' })).toEqual(['Belgelerim /belgelerim']);
    expect(links({ status: 'suspended' })).toEqual([]);
    expect(links({ role: 'admin', status: 'active' })).toEqual([]);
  });
});

describe('homeModel', () => {
  const job = (status: Job['status'], statusChangedAt: string, driverPayout = 1000) => ({ id: statusChangedAt, status, statusChangedAt, driverPayout }) as Job;

  it('picks the most recently moved unfinished job', () => {
    const jobs = [job('completed', '2026-12-04T10:00:00Z'), job('loaded', '2026-12-03T10:00:00Z'), job('inTransit', '2026-12-04T08:00:00Z')];
    expect(activeJobOf(jobs)?.status).toBe('inTransit');
    expect(activeJobOf([job('completed', '2026-12-04T10:00:00Z')])).toBeNull();
  });

  it('sums the payouts of the jobs completed since Monday (Turkey time)', () => {
    const now = new Date('2026-12-04T12:00:00Z'); // Cuma
    const jobs = [
      job('completed', '2026-11-30T08:00:00Z', 5000), // Pazartesi
      job('completed', '2026-11-29T20:00:00Z', 7000), // Pazar, geçen hafta
      job('inTransit', '2026-12-02T08:00:00Z', 9000),
    ];
    expect(weekSummary(jobs, now)).toEqual({ earnings: 5000, completed: 2 });
  });

  it('writes names, codes and times the Turkish way', () => {
    expect(firstName('Mehmet Aydın')).toBe('Mehmet');
    expect(initials('Mehmet Ali Aydın', 'Şoför')).toBe('MA');
    expect(initials(null, 'işveren')).toBe('İ');
    expect(cityCode('İnegöl')).toBe('İNE');
    expect(cityCode('Diyarbakır')).toBe('DİY');
    const now = new Date('2026-12-04T09:00:00Z');
    expect(whenText('2026-12-04T11:00:00Z', now)).toBe('Bugün 14:00');
    expect(whenText('2026-12-05T05:00:00Z', now)).toBe('Yarın 08:00');
    expect(whenText('2026-12-07T05:00:00Z', now)).toBe('Pzt 08:00');
  });
});
