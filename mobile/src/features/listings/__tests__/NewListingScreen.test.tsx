import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { NewListingScreen } from '@/features/listings/NewListingScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleListing, samplePlaces, sampleQuote, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

type Routes = Parameters<typeof mockApi>[0];

async function open(routes: Routes = {}) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({
    'GET /places': { status: 200, body: samplePlaces() },
    'POST /listings/quote': { status: 200, body: sampleQuote() },
    'POST /listings': { status: 201, body: { listing: sampleListing(), belowSuggested: false } },
    ...routes,
  });
  await renderWithQuery(<NewListingScreen />);
  await screen.findByText('Nereden nereye?');
  return fetchMock;
}

async function choose(field: RegExp, option: string) {
  await fireEvent.press(screen.getAllByRole('button', { name: field })[0]);
  await fireEvent.press(await screen.findByRole('button', { name: option }));
}

/** İl ve ilçe seçimi; kartlar sırayla doldurulduğu için her seferinde ilk boş kutu seçilir. */
async function fillRoute() {
  await choose(/^İl: Seç$/, 'Bursa');
  await choose(/^İlçe: Seç$/, 'Nilüfer');
  await fireEvent.changeText(screen.getByLabelText('Yükleme yeri açık adres'), 'Nilüfer OSB, Kayapa Cd. 12');
  await choose(/^İl: Seç$/, 'Ankara');
  await choose(/^İlçe: Seç$/, 'Sincan');
  await fireEvent.changeText(screen.getByLabelText('Teslim yeri açık adres'), 'Sincan 1. OSB, Ahi Evran Cd. 5');
  await screen.findByText('Yaklaşık 383 km');
}

function body(fetchMock: jest.Mock, path: string) {
  const call = fetchMock.mock.calls.filter(([url]) => new URL(url as string).pathname === path).pop();
  return JSON.parse((call![1] as { body: string }).body);
}

describe('NewListingScreen (UC-02)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('explains what is missing before the route is filled', async () => {
    await open();

    expect(screen.getByRole('button', { name: 'Devam: Yük bilgileri' })).toBeDisabled();
    expect(screen.getByText('Yükleme yeri ilini ve ilçesini seç.')).toBeTruthy();
  });

  it('finds provinces by typing, ignoring Turkish case', async () => {
    await open();

    await fireEvent.press(screen.getAllByRole('button', { name: /^İl: Seç$/ })[0]);
    await fireEvent.changeText(screen.getByLabelText('İl seç ara'), 'istanbul');

    expect(screen.getByRole('button', { name: 'İstanbul' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bursa' })).toBeNull();
  });

  it('publishes a listing through the four steps', async () => {
    const fetchMock = await open();

    await fillRoute();
    expect(body(fetchMock, '/listings/quote')).toMatchObject({ pickupDistrictId: 1612, deliveryDistrictId: 622, freight: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Yük bilgileri' }));

    await fireEvent.press(screen.getByRole('radio', { name: 'Gıda (kuru)' }));
    await fireEvent.changeText(screen.getByLabelText('Ağırlık (ton)'), '18');
    expect(screen.getByRole('radio', { name: 'Tanker' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Navlun' }));

    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    expect(screen.getByText('Aralıkta')).toBeTruthy();
    expect(screen.getByText('−₺555')).toBeTruthy();
    expect(screen.getByText('₺17.945')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Kontrol et' }));

    expect(screen.getByText('Bursa · Nilüfer')).toBeTruthy();
    expect(screen.getByText('Yaklaşık 383 km')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'İlanı yayınla' }));

    expect(await screen.findByText('İlanın yayında')).toBeTruthy();
    const sent = body(fetchMock, '/listings');
    expect(sent.pickup).toMatchObject({ districtId: 1612, address: 'Nilüfer OSB, Kayapa Cd. 12', pin: null });
    expect(sent.pickup.from).toMatch(/T08:00:00\+03:00$/);
    expect(sent.cargo).toEqual({ cargoType: 'dryFood', weightTons: 18, palletCount: null, requiredTrailer: 'curtainsider', adrClass: null });
    expect(sent.freight).toBe(18500);

    await fireEvent.press(screen.getByRole('button', { name: 'İlanlarıma dön' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('warns when the freight is below the suggested range but still allows it', async () => {
    await open();
    await fillRoute();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Yük bilgileri' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Gıda (kuru)' }));
    await fireEvent.changeText(screen.getByLabelText('Ağırlık (ton)'), '18');
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Navlun' }));

    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '12000');

    expect(screen.getByTestId('below-warning')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Devam: Kontrol et' })).toBeEnabled();
  });

  it('blocks an impossible delivery time (3a)', async () => {
    await open();
    await fillRoute();
    // Teslim, yüklemeyle aynı gün 08:00–09:00 olsun.
    await fireEvent.press(screen.getAllByRole('radio', { name: /^Yarın / })[1]);
    await choose(/^Bitiş: 17:00$/, '09:00');

    expect(await screen.findAllByText(/383 km yol yaklaşık 6 saat sürer: teslim en erken/)).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Devam: Yük bilgileri' })).toBeDisabled();
  });

  it('switches to a compatible trailer when the cargo changes', async () => {
    await open();
    await fillRoute();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Yük bilgileri' }));

    await fireEvent.press(screen.getByRole('radio', { name: 'Dökme sıvı' }));

    expect(screen.getByRole('radio', { name: 'Tanker' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Tenteli dorse' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('switch', { name: 'Tehlikeli madde (ADR)' }));
    expect(screen.getByText('ADR sınıfını seç.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'ADR sınıf 3 Yanıcı sıvı' }));
    expect(screen.queryByText('ADR sınıfını seç.')).toBeNull();
  });

  it('saves a map pin and sends it with the listing', async () => {
    const fetchMock = await open();
    await fillRoute();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Haritada düzelt' })[0]);
    const map = screen.getByTestId('map');
    await fireEvent(map, 'regionChangeComplete', { latitude: 40.244, longitude: 28.94, latitudeDelta: 0.06, longitudeDelta: 0.06 });
    expect(screen.getByText('İlçe merkezine 3,2 km')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Konumu kaydet' }));

    expect(screen.getByText('Konum haritadan seçildi')).toBeTruthy();
    await waitFor(() => expect(body(fetchMock, '/listings/quote').pickupPin).toEqual({ latitude: 40.244, longitude: 28.94 }));
  });

  it('does not save a pin far from the district', async () => {
    await open();
    await fillRoute();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Haritada düzelt' })[0]);
    await fireEvent(screen.getByTestId('map'), 'regionChangeComplete', { latitude: 38.42, longitude: 27.14, latitudeDelta: 1, longitudeDelta: 1 });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Konumu kaydet' })).toBeDisabled();
  });

  it('shows the server error when publishing fails', async () => {
    await open({ 'POST /listings': problem(403, 'forbidden', 'Hesabın onaylanınca ilan yayınlayabilirsin.') });
    await fillRoute();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Yük bilgileri' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Gıda (kuru)' }));
    await fireEvent.changeText(screen.getByLabelText('Ağırlık (ton)'), '18');
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Navlun' }));
    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Kontrol et' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Yük düzenle' }));
    expect(screen.getByText('Ne taşınacak?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Navlun' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Kontrol et' }));
    await fireEvent.press(screen.getByRole('button', { name: 'İlanı yayınla' }));

    expect(await screen.findByText('Hesabın onaylanınca ilan yayınlayabilirsin.')).toBeTruthy();
    expect(screen.queryByText('İlanın yayında')).toBeNull();
  });
});
