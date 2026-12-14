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

describe('PreferencesScreen (UC-01)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('lets a driver waiting for approval save preferences', async () => {
    await open(samplePreferences());

    expect(screen.getByTestId('pending-banner')).toBeTruthy();
    expect(screen.getByText('Tenteli dorse')).toBeTruthy();
    expect(screen.getByText('16MK482 · 26 ton')).toBeTruthy();
  });

  it('saves the edited preferences', async () => {
    const fetchMock = await open(samplePreferences());

    await fireEvent.press(screen.getByRole('switch', { name: 'Yüksek değerli' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ege' }));
    await fireEvent.press(screen.getByRole('radio', { name: '400 km' }));
    await fireEvent.press(screen.getByRole('button', { name: '50 km artır' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tercihleri kaydet' }));

    expect(await screen.findByTestId('saved-note')).toBeTruthy();
    expect(savedBody(fetchMock)).toEqual({
      vehicle: { plate: '16MK482', trailerType: 'curtainsider', capacityTons: 26 },
      adrClasses: [],
      cargoTypes: ['generalPallet', 'dryFood', 'fragile', 'highValue'],
      regions: ['marmara', 'centralAnatolia', 'aegean'],
      maxDistanceKm: 450,
    });
  });

  it('removes cargo the new trailer cannot carry', async () => {
    await open(samplePreferences());

    await fireEvent.press(screen.getByRole('button', { name: 'Aracı düzenle' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Tanker' }));

    expect(screen.getByText('Tanker ile taşınamayacağı için çıkarıldı: Paletli genel yük, Gıda (kuru), Kırılabilir / hassas.')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Paletli genel yük' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tercihleri kaydet' })).toBeDisabled();
    expect(screen.getByText('En az bir yük türü seç.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('switch', { name: 'Dökme sıvı' }));
    expect(screen.getByRole('button', { name: 'Tercihleri kaydet' })).toBeEnabled();
  });

  it('locks ADR classes until the ADR document is approved', async () => {
    await open(samplePreferences());

    expect(screen.queryByRole('checkbox', { name: 'ADR sınıf 3 Yanıcı sıvı' })).toBeNull();
    expect(screen.getByText('Tehlikeli madde (ADR) kapalı')).toBeTruthy();
    expect(screen.getByText('Tehlikeli madde taşımak için geçerli ADR belgesi gerekir.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'ADR belgesi yükle' }));
    expect(router.push).toHaveBeenCalledWith('/belgelerim');
  });

  it('allows ADR classes with a valid ADR document', async () => {
    const fetchMock = await open(samplePreferences({ adrDocument: { state: 'valid', validUntil: '2027-02-03' } }));

    expect(screen.getByText("ADR belgen onaylı · 03.02.2027'ye kadar geçerli")).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'ADR sınıf 3 Yanıcı sıvı' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tercihleri kaydet' }));

    await waitFor(() => expect(savedBody(fetchMock).adrClasses).toEqual(['flammableLiquids']));
  });

  it('asks for the vehicle first when there is none', async () => {
    await open(samplePreferences({ vehicle: null, cargoTypes: [] }));

    expect(screen.getByLabelText('Plaka')).toBeTruthy();
    expect(screen.getByText('Önce dorse tipini seç.')).toBeTruthy();
    expect(screen.getByText('Dorse tipini seç.')).toBeTruthy();
  });

  it('shows the server error when saving fails', async () => {
    await open(samplePreferences(), {
      'PUT /me/preferences': problem(409, 'conflict', 'Bu plaka başka bir şoföre kayıtlı.'),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Tercihleri kaydet' }));

    expect(await screen.findByText('Bu plaka başka bir şoföre kayıtlı.')).toBeTruthy();
  });
});
