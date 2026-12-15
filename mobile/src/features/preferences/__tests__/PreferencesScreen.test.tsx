import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { PreferencesScreen } from '@/features/preferences/PreferencesScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, samplePreferences, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

type Routes = Parameters<typeof mockApi>[0];

async function open(view: object, routes: Routes = {}) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({
    'GET /me/preferences': { status: 200, body: view },
    'PUT /me/preferences': (body) => ({ status: 200, body: { ...view, ...(body as object) } }),
    'POST /me/preferences/preview': { status: 200, body: { matchingListings: 12 } },
    ...routes,
  });
  await renderWithQuery(<PreferencesScreen />);
  await screen.findByText('Yük tercihlerim');
  return fetchMock;
}

function savedBody(fetchMock: jest.Mock) {
  const call = fetchMock.mock.calls.find(([, init]) => (init as { method?: string })?.method === 'PUT');
  return JSON.parse((call![1] as { body: string }).body);
}

const row = (name: RegExp) => screen.getByRole('button', { name });
const apply = () => fireEvent.press(screen.getByRole('button', { name: /^Uygula/ }));

describe('PreferencesScreen (UC-01)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('sums up the preferences on one ticket with the matching count', async () => {
    await open(samplePreferences());

    expect(screen.getByTestId('pending-banner')).toBeTruthy();
    expect(screen.getByText('16 MK 482')).toBeTruthy();
    expect(screen.getByText('Tenteli dorse · 26 t')).toBeTruthy();
    expect(screen.getByText('Paletli, gıda, kırılabilir')).toBeTruthy();
    expect(screen.getByText('Kapalı')).toBeTruthy();
    expect(screen.getByText('Marmara, İç Anadolu')).toBeTruthy();
    expect(await screen.findByText('12')).toBeTruthy();
    // Onay bekleyen şoför pazarı henüz göremez.
    expect(screen.queryByText('Pazarda gör ›')).toBeNull();
  });

  it('applies a sheet and saves right away', async () => {
    const fetchMock = await open(samplePreferences());

    await fireEvent.press(row(/^yük türleri:/));
    expect(screen.getByText('Ne taşırsın?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('switch', { name: 'Yüksek değerli' }));
    expect(await screen.findByRole('button', { name: 'Uygula · 12 ilan' })).toBeTruthy();
    await apply();
    expect(await screen.findByTestId('saved-note')).toBeTruthy();

    await fireEvent.press(row(/^bölgeler:/));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ege' }));
    await apply();
    await fireEvent.press(row(/^mesafe:/));
    await fireEvent.press(screen.getByRole('radio', { name: '400 km' }));
    await fireEvent.press(screen.getByRole('button', { name: '50 km artır' }));
    await apply();

    await waitFor(() => expect(fetchMock.mock.calls.filter(([, init]) => (init as { method?: string })?.method === 'PUT')).toHaveLength(3));
    const puts = fetchMock.mock.calls.filter(([, init]) => (init as { method?: string })?.method === 'PUT');
    expect(JSON.parse((puts[2][1] as { body: string }).body)).toEqual({
      vehicle: { plate: '16MK482', trailerType: 'curtainsider', capacityTons: 26 },
      adrClasses: [],
      cargoTypes: ['generalPallet', 'dryFood', 'fragile', 'highValue'],
      regions: ['marmara', 'centralAnatolia', 'aegean'],
      maxDistanceKm: 450,
    });
    const previews = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me/preferences/preview'));
    expect(previews.length).toBeGreaterThan(0);
  });

  it('closes a sheet without changing the ticket', async () => {
    const fetchMock = await open(samplePreferences());

    await fireEvent.press(row(/^bölgeler:/));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ege' }));
    await fireEvent.press(screen.getByLabelText('Pencereyi kapat'));

    expect(screen.getByText('Marmara, İç Anadolu')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => (init as { method?: string })?.method === 'PUT')).toBe(false);
  });

  it('removes cargo the new trailer cannot carry and waits for a new choice', async () => {
    const fetchMock = await open(samplePreferences());

    await fireEvent.press(row(/^aracım:/));
    await fireEvent.press(screen.getByRole('radio', { name: 'Tanker' }));
    expect(screen.getAllByText('Tanker ile taşınamayacağı için çıkarıldı: Paletli genel yük, Gıda (kuru), Kırılabilir / hassas.').length).toBeGreaterThan(0);
    await apply();

    expect(screen.getByText('· En az bir yük türü seç.')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => (init as { method?: string })?.method === 'PUT')).toBe(false);

    await fireEvent.press(row(/^yük türleri:/));
    expect(screen.getByRole('switch', { name: 'Paletli genel yük' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('switch', { name: 'Dökme sıvı' }));
    await apply();

    await waitFor(() => expect(savedBody(fetchMock).cargoTypes).toEqual(['liquidBulk']));
    expect(savedBody(fetchMock).vehicle.trailerType).toBe('tanker');
  });

  it('locks ADR classes until the ADR document is approved', async () => {
    await open(samplePreferences());

    await fireEvent.press(row(/^tehlikeli madde:/));
    expect(screen.getByRole('checkbox', { name: 'ADR sınıf 3 Yanıcı sıvı' })).toBeDisabled();
    expect(screen.getByText('Tehlikeli madde taşımak için geçerli ADR belgesi gerekir.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'ADR belgesi yükle ›' }));
    expect(router.push).toHaveBeenCalledWith('/belgelerim');
  });

  it('allows ADR classes with a valid ADR document', async () => {
    const fetchMock = await open(samplePreferences({ adrDocument: { state: 'valid', validUntil: '2027-02-03' } }));

    await fireEvent.press(row(/^tehlikeli madde:/));
    expect(screen.getByText("ADR belgen onaylı · 03.02.2027'ye kadar geçerli")).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'ADR sınıf 3 Yanıcı sıvı' }));
    await apply();

    await waitFor(() => expect(savedBody(fetchMock).adrClasses).toEqual(['flammableLiquids']));
    expect(screen.getByText('Sınıf 3')).toBeTruthy();
  });

  it('opens the vehicle sheet first when there is none', async () => {
    const fetchMock = await open(samplePreferences({ vehicle: null, cargoTypes: [] }));

    expect(screen.getByText('Aracın')).toBeTruthy();
    expect(screen.getByLabelText('Plaka')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Uygula/ })).toBeDisabled();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/preview'))).toBe(false);
  });

  it('shows the server error when saving fails', async () => {
    await open(samplePreferences(), {
      'PUT /me/preferences': problem(409, 'conflict', 'Bu plaka başka bir şoföre kayıtlı.'),
    });

    await fireEvent.press(row(/^mesafe:/));
    await apply();

    expect(await screen.findByText('Bu plaka başka bir şoföre kayıtlı.')).toBeTruthy();
  });
});
