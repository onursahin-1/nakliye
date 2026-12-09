import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { MarketScreen } from '@/features/market/MarketScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleMarketListing, samplePlaces, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

type Routes = Parameters<typeof mockApi>[0];

const unfit = sampleMarketListing({
  id: 'market-3',
  pickup: { ...sampleMarketListing().pickup, district: 'İnegöl' },
  cargoType: 'coldChain',
  requiredTrailer: 'reefer',
  fits: false,
  unmet: ['trailer', 'cargoType'],
  driverPayout: 19400,
});

async function open(routes: Routes = {}) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({
    'GET /places': { status: 200, body: samplePlaces() },
    'GET /market/listings': { status: 200, body: { profileReady: true, items: [sampleMarketListing()], hiddenCount: 1 } },
    ...routes,
  });
  await renderWithQuery(<MarketScreen />);
  return fetchMock;
}

/** Son arama isteğinin sorgu parametreleri. */
function lastQuery(fetchMock: jest.Mock): URLSearchParams {
  const call = fetchMock.mock.calls.filter(([url]) => new URL(url as string).pathname === '/market/listings').pop();
  return new URL(call![0] as string).searchParams;
}

describe('Yük pazarı (UC-03)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('searches around the phone location and lists matching listings', async () => {
    const fetchMock = await open();

    expect(await screen.findByText('Güzergahına uygun 1 ilan')).toBeTruthy();
    expect(screen.getByText('Bursa · Nilüfer')).toBeTruthy();
    expect(screen.getByText('Başlangıç · konumundan')).toBeTruthy();
    expect(screen.getByText('₺17.945')).toBeTruthy();
    expect(screen.getByText('6,2 km yakında')).toBeTruthy();
    expect(screen.getByText('1 ilan aracına ya da tercihlerine uymadığı için gizlendi.')).toBeTruthy();
    const query = lastQuery(fetchMock);
    expect(query.get('originLat')).toBe('40.22');
    expect(query.get('radiusKm')).toBe('50');
    expect(query.get('matchOnly')).toBe('true');

    await fireEvent.press(screen.getByRole('button', { name: /^Bursa → Ankara/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pazar/[id]', params: { id: 'market-1', originLat: '40.22', originLng: '28.95' } });
  });

  it('shows listings that do not fit when the filter is turned off (4a), and sorts', async () => {
    const fetchMock = await open();
    await screen.findByText('Güzergahına uygun 1 ilan');
    mockApi({
      'GET /places': { status: 200, body: samplePlaces() },
      'GET /market/listings': { status: 200, body: { profileReady: true, items: [sampleMarketListing(), unfit], hiddenCount: 0 } },
    });

    await fireEvent.press(screen.getByRole('switch', { name: 'Tercihlerime uygun' }));

    expect(await screen.findByText('2 ilan · 1 tanesi aracına uymuyor')).toBeTruthy();
    expect(screen.getByText('Frigorifik gerekli')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Sırala: En yüksek ücret' }));
    await waitFor(() => expect(lastQuery(globalThis.fetch as jest.Mock).get('sort')).toBe('payout'));
    expect(lastQuery(globalThis.fetch as jest.Mock).get('matchOnly')).toBe('false');
    expect(fetchMock).toBeDefined();
  });

  it('asks for a province or district when location is not allowed (1a)', async () => {
    jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValueOnce({ granted: false } as never);
    const fetchMock = await open();

    expect(await screen.findByText('Nereden yük almak istiyorsun?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'İl ya da ilçe seç' }));
    expect(screen.getByRole('radio', { name: 'Konumum' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'İl / ilçe seç' }));
    await fireEvent.changeText(screen.getByLabelText('İl ya da ilçe ara'), 'nil');
    await fireEvent.press(screen.getByRole('button', { name: 'Nilüfer, Bursa' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Varış: Seçilmedi' }));
    await fireEvent.changeText(screen.getByLabelText('İl ya da ilçe ara'), 'ankara');
    await fireEvent.press(screen.getByRole('button', { name: 'Sincan, Ankara' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Varış yarıçapı: Tüm il' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Yükleme tarihi: Yarın' }));
    await fireEvent.press(screen.getByRole('button', { name: 'İlanları göster' }));

    expect(await screen.findByText('Güzergahına uygun 1 ilan')).toBeTruthy();
    expect(screen.getByText('Ankara · Sincan')).toBeTruthy();
    expect(screen.getByText('Yükleme: yarın')).toBeTruthy();
    const query = lastQuery(fetchMock);
    expect(query.get('originLat')).toBe('40.2156');
    expect(query.get('destProvince')).toBe('Ankara');
  });

  it('suggests widening the search when nothing is found (3a)', async () => {
    const fetchMock = await open({ 'GET /market/listings': { status: 200, body: { profileReady: true, items: [], hiddenCount: 2 } } });

    expect(await screen.findByText('Bu güzergahta şu an uygun ilan yok')).toBeTruthy();
    expect(screen.getByText(/2 ilan aracına ya da tercihlerine uymadığı için gizlendi/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yarıçapı 100 km yap' }));

    await waitFor(() => expect(lastQuery(fetchMock).get('radiusKm')).toBe('100'));
  });

  it('sends a driver without preferences to the preferences page', async () => {
    await open({ 'GET /market/listings': { status: 200, body: { profileReady: false, items: [], hiddenCount: 0 } } });

    expect(await screen.findByText('Önce aracını ve yük tercihlerini kaydet')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yük tercihlerim' }));

    expect(router.push).toHaveBeenCalledWith('/tercihler');
  });

  it('shows the listings on the map', async () => {
    await open({ 'GET /market/listings': { status: 200, body: { profileReady: true, items: [sampleMarketListing(), { ...unfit, fits: true, unmet: [] }], hiddenCount: 0 } } });
    await screen.findByText('Güzergahına uygun 2 ilan');

    await fireEvent.press(screen.getByRole('tab', { name: 'Harita' }));

    expect(screen.getByTestId('map')).toBeTruthy();
    expect(screen.getByTestId('map-circle').props.radius).toBe(50_000);
    expect(screen.getByTestId('market-market-1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pin-market-3'));
    expect(screen.getByTestId('market-market-3')).toBeTruthy();
    expect(screen.queryByTestId('market-market-1')).toBeNull();
  });

  it('slides the list / map background to the chosen view once the tabs are measured', async () => {
    await open({ 'GET /market/listings': { status: 200, body: { profileReady: true, items: [sampleMarketListing()], hiddenCount: 0 } } });
    await screen.findByText('Güzergahına uygun 1 ilan');
    const measure = async (name: string, x: number) =>
      fireEvent(screen.getByRole('tab', { name }), 'layout', { nativeEvent: { layout: { x, y: 4, width: 150, height: 44 } } });

    // Ölçülmeden önce seçili sekme kendi zeminini taşır; ölçülünce tek bir kayan zemin çizilir.
    expect(screen.queryByTestId('view-pill')).toBeNull();
    await measure('Liste', 4);
    await measure('Harita', 158);
    expect(screen.getByTestId('view-pill')).toBeTruthy();

    // Haritaya geçince koyu üst çubuktaki seçim de ölçülür ve zemin listeden haritaya kayar.
    await fireEvent.press(screen.getByRole('tab', { name: 'Harita' }));
    await measure('Liste', 4);
    await measure('Harita', 90);
    expect(screen.getByTestId('view-pill')).toBeTruthy();
  });

  it('shows the server error', async () => {
    await open({ 'GET /market/listings': { status: 403, body: { status: 403, code: 'forbidden', detail: 'Hesabın onaylanınca yük arayabilirsin.' } } });

    expect(await screen.findByText('Hesabın onaylanınca yük arayabilirsin.')).toBeTruthy();
  });
});
