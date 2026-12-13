import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { NewListingScreen } from '@/features/listings/NewListingScreen';
import { WHEEL_ROW } from '@/features/listings/Wheel';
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

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

/** Tek kutudan ilçe arar ve seçer: "nil" → "Nilüfer, Bursa". */
async function pickPlace(stop: 'Yükleme yeri' | 'Teslim yeri', text: string, option: string) {
  await press(new RegExp(`^${stop}: `));
  await fireEvent.changeText(screen.getByLabelText('İl ya da ilçe ara'), text);
  await fireEvent.press(await screen.findByRole('button', { name: option }));
}

async function fillRoute() {
  await pickPlace('Yükleme yeri', 'nil', 'Nilüfer, Bursa');
  await fireEvent.changeText(screen.getByLabelText('Yükleme yeri açık adres'), 'Nilüfer OSB, Kayapa Cd. 12');
  await pickPlace('Teslim yeri', 'sinc', 'Sincan, Ankara');
  await fireEvent.changeText(screen.getByLabelText('Teslim yeri açık adres'), 'Sincan 1. OSB, Ahi Evran Cd. 5');
  await screen.findByText('≈ 383 km · yaklaşık 6 saat yol');
}

async function fillCargo() {
  await fireEvent.press(screen.getByRole('radio', { name: 'Gıda (kuru)' }));
  await fireEvent.changeText(screen.getByLabelText('Ağırlık (ton)'), '18');
}

/** Güzergahı doldurur, varsayılan saatlerle yük adımına geçer. */
async function toCargo() {
  await fillRoute();
  await press('Devam: Zaman');
  await press('Devam: Yük bilgileri');
}

function body(fetchMock: jest.Mock, path: string) {
  const call = fetchMock.mock.calls.filter(([url]) => new URL(url as string).pathname === path).pop();
  return JSON.parse((call![1] as { body: string }).body);
}

/** Beklenen tarihler 27 Ekim 2026'ya göre yazıldı; testin sonucu bugünün tarihine bağlı kalmasın diye saat sabitlenir. */
const FIXED_NOW = new Date('2026-10-27T06:00:00Z');
const REAL_TIMERS = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;


// Çok adımlı form testleri CI makinesi yoğunken 5 sn'yi aşabiliyor (yavaşlık, hata değil).
jest.setTimeout(20_000);

describe('NewListingScreen (UC-02)', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: FIXED_NOW, doNotFake: [...REAL_TIMERS] });
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('explains what is missing before the route is filled', async () => {
    await open();

    expect(screen.getByRole('button', { name: 'Devam: Zaman' })).toBeDisabled();
    expect(screen.getByText('Yükleme yeri ilini ve ilçesini seç.')).toBeTruthy();
    expect(screen.getByLabelText('Adım 1 / 5: Güzergah')).toBeTruthy();
  });

  it('finds a district from one search box, ignoring Turkish case', async () => {
    await open();
    await press(/^Yükleme yeri: /);

    await fireEvent.changeText(screen.getByLabelText('İl ya da ilçe ara'), 'istanbul');
    expect(screen.getByRole('button', { name: 'Adalar, İstanbul' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nilüfer, Bursa' })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('İl ya da ilçe ara'), 'zzz');
    expect(screen.getByText('Bu adla bir il ya da ilçe bulunamadı.')).toBeTruthy();
  });

  it('lets the user browse a province when the search box is empty', async () => {
    await open();
    await press(/^Yükleme yeri: /);

    await press('Bursa ilçeleri');
    await press('Tüm iller');
    await press('Bursa ilçeleri');
    await press('Nilüfer, Bursa');

    expect(screen.getByRole('button', { name: 'Yükleme yeri: Bursa › Nilüfer' })).toBeTruthy();
  });

  it('publishes a listing through the five steps', async () => {
    const fetchMock = await open();

    await fillRoute();
    expect(body(fetchMock, '/listings/quote')).toMatchObject({ pickupDistrictId: 1612, deliveryDistrictId: 622, freight: null });
    await press('Devam: Zaman');

    expect(screen.getByText('Ne zaman?')).toBeTruthy();
    expect(screen.getByLabelText('Şoförlerin göreceği bilet: Nilüfer → Sincan, ≈ 383 km, navlun girilmedi')).toBeTruthy();
    expect(screen.getByText('Yarın · 28 Ekim Çarşamba')).toBeTruthy();
    expect(screen.getByText('Yol ≈ 6 saat · en erken varış Çar 28 Eki 14:00')).toBeTruthy();
    await press('Devam: Yük bilgileri');

    await fillCargo();
    expect(screen.queryByRole('radio', { name: 'Tanker' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Tenteli dorse' })).toBeChecked();
    await press('Devam: Navlun');

    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    expect(screen.getByDisplayValue('18.500')).toBeTruthy();
    expect(screen.getByText('Aralıkta')).toBeTruthy();
    expect(screen.getByText('−₺555')).toBeTruthy();
    expect(screen.getByText('₺17.945')).toBeTruthy();
    await press('Devam: Kontrol et');

    expect(screen.getByText('Her şey doğru mu?')).toBeTruthy();
    expect(screen.getByText('Bursa · Nilüfer')).toBeTruthy();
    expect(screen.getByText('Yükleme: Yarın, 28 Eki · 08:00–12:00')).toBeTruthy();
    expect(screen.getByText('18 ton')).toBeTruthy();
    await press('İlanı yayınla');

    expect(await screen.findByText('İlanın yayında')).toBeTruthy();
    const sent = body(fetchMock, '/listings');
    expect(sent.pickup).toMatchObject({ districtId: 1612, address: 'Nilüfer OSB, Kayapa Cd. 12', pin: null });
    expect(sent.pickup.from).toMatch(/T08:00:00\+03:00$/);
    expect(sent.cargo).toEqual({ cargoType: 'dryFood', weightTons: 18, palletCount: null, requiredTrailer: 'curtainsider', adrClass: null });
    expect(sent.freight).toBe(18500);

    await press('İlanlarıma dön');
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('changes a time window with the wheels', async () => {
    const fetchMock = await open();
    await fillRoute();
    await press('Devam: Zaman');

    await press('Yükleme zamanını değiştir');
    await fireEvent.press(screen.getByRole('radio', { name: /^Per 29 / }));
    await press('Başlangıç saati 12');
    await press('Başlangıç dakikası 30');
    // Bitiş çarkı kaydırılır; bırakılınca en yakın satıra (15:00) oturur.
    await fireEvent.scroll(screen.getByTestId('wheel-Bitiş saati'), { nativeEvent: { contentOffset: { x: 0, y: 15 * WHEEL_ROW + 10 } } });
    await waitFor(() => expect(screen.getByText('2 saat 30 dakikalık aralık')).toBeTruthy());
    await press('Tamam');

    expect(screen.getByText('Perşembe · 29 Ekim')).toBeTruthy();
    expect(screen.getByText('2 saat 30 dakikalık yükleme aralığı')).toBeTruthy();
    // Teslim (29 Eki 08:00–17:00) artık yetişmiyor: yükleme 12:30'da başlıyor, yol 6 saat.
    expect(screen.getAllByText(/teslim en erken 29 Eki 18:30/)).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Devam: Yük bilgileri' })).toBeDisabled();
    expect(screen.getByText('Teslim zamanını düzeltince devam edebilirsin.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'B · Teslim' }));
    await press('Teslim zamanını değiştir');
    await fireEvent.press(screen.getByRole('radio', { name: /^Cum 30 / }));
    await press('Tamam');
    await press('Devam: Yük bilgileri');
    await fillCargo();
    await press('Devam: Navlun');
    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    await press('Devam: Kontrol et');
    await press('İlanı yayınla');

    await screen.findByText('İlanın yayında');
    const sent = body(fetchMock, '/listings');
    expect(sent.pickup).toMatchObject({ from: '2026-10-29T12:30:00+03:00', to: '2026-10-29T15:00:00+03:00' });
    expect(sent.delivery).toMatchObject({ from: '2026-10-30T08:00:00+03:00', to: '2026-10-30T17:00:00+03:00' });
  });

  it('does not accept a window that ends before it starts', async () => {
    await open();
    await fillRoute();
    await press('Devam: Zaman');
    await press('Yükleme zamanını değiştir');

    await press('Bitiş saati 07');

    expect(screen.getByText('Bitiş, başlangıçtan sonra olmalı.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tamam' })).toBeDisabled();
    await press('Vazgeç');
    expect(screen.getByText('4 saatlik yükleme aralığı')).toBeTruthy();
  });

  it('blocks an impossible delivery time (3a)', async () => {
    await open();
    await fillRoute();
    await press('Devam: Zaman');

    await fireEvent.press(screen.getByRole('tab', { name: 'B · Teslim' }));
    await press('Teslim zamanını değiştir');
    await fireEvent.press(screen.getByRole('radio', { name: /^Yarın / }));
    await press('Bitiş saati 09');
    await press('Tamam');

    expect(screen.getAllByText(/383 km yol yaklaşık 6 saat sürer: teslim en erken 28 Eki 14:00/)).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Devam: Yük bilgileri' })).toBeDisabled();
  });

  it('warns when the freight is below the suggested range but still allows it', async () => {
    await open();
    await toCargo();
    await fillCargo();
    await press('Devam: Navlun');

    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '12000');

    expect(screen.getByTestId('below-warning')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Devam: Kontrol et' })).toBeEnabled();
    await press('Önerilen fiyatı kullan');
    expect(screen.getByDisplayValue('17.240')).toBeTruthy();
    expect(screen.queryByTestId('below-warning')).toBeNull();
  });

  it('offers only trailers that can carry the cargo', async () => {
    await open();
    await toCargo();

    await fireEvent.press(screen.getByRole('radio', { name: 'Dökme sıvı' }));

    expect(screen.getByRole('radio', { name: 'Tanker' })).toBeChecked();
    expect(screen.getByText('Dökme sıvı yalnızca bu dorseyle taşınır.')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Tenteli dorse' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Ağırlık (ton)'), '24');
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
    await press('Konumu kaydet');

    expect(screen.getByText('Haritadan seçildi · merkeze 3,2 km')).toBeTruthy();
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

  it('goes back step by step and leaves from the first step', async () => {
    await open();
    await fillRoute();
    await press('Devam: Zaman');

    await press('Önceki adım');
    expect(screen.getByText('Nereden nereye?')).toBeTruthy();
    await press('Geri dön');
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('shows the server error when publishing fails', async () => {
    await open({ 'POST /listings': problem(403, 'forbidden', 'Hesabın onaylanınca ilan yayınlayabilirsin.') });
    await toCargo();
    await fillCargo();
    await press('Devam: Navlun');
    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    await press('Devam: Kontrol et');

    await press('Yük düzenle');
    expect(screen.getByText('Ne taşınacak?')).toBeTruthy();
    await press('Devam: Navlun');
    await press('Devam: Kontrol et');
    await press('Saatleri düzenle');
    expect(screen.getByText('Ne zaman?')).toBeTruthy();
    await press('Devam: Yük bilgileri');
    await press('Devam: Navlun');
    await press('Devam: Kontrol et');
    await press('İlanı yayınla');

    expect(await screen.findByText('Hesabın onaylanınca ilan yayınlayabilirsin.')).toBeTruthy();
    expect(screen.queryByText('İlanın yayında')).toBeNull();
  });
  it('swaps the loading and delivery places but keeps the times', async () => {
    await open();
    await fillRoute();

    await press('Yükleme ve teslim yerini değiştir');

    expect(screen.getByRole('button', { name: 'Yükleme yeri: Ankara › Sincan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Teslim yeri: Bursa › Nilüfer' })).toBeTruthy();
    expect(screen.getByLabelText('Yükleme yeri açık adres')).toHaveDisplayValue('Sincan 1. OSB, Ahi Evran Cd. 5');
    await press('Devam: Zaman');
    expect(screen.getByText('Yarın · 28 Ekim Çarşamba')).toBeTruthy();
  });

  it('sets a window with a day card and a ready range', async () => {
    const fetchMock = await open();
    await fillRoute();
    await press('Devam: Zaman');

    await fireEvent.press(screen.getByRole('tab', { name: 'B · Teslim' }));
    await fireEvent.press(screen.getByRole('radio', { name: /^Gün: Cum 30 / }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Öğleden sonra, 12:00–17:00' }));

    expect(screen.getByText('Cuma · 30 Ekim')).toBeTruthy();
    expect(screen.getByText('5 saatlik teslim aralığı')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Öğleden sonra, 12:00–17:00' })).toBeChecked();
    await press('Devam: Yük bilgileri');
    await fillCargo();
    await press('Devam: Navlun');
    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '18500');
    await press('Devam: Kontrol et');
    await press('İlanı yayınla');

    await screen.findByText('İlanın yayında');
    expect(body(fetchMock, '/listings').delivery).toMatchObject({ from: '2026-10-30T12:00:00+03:00', to: '2026-10-30T17:00:00+03:00' });
  });
});
