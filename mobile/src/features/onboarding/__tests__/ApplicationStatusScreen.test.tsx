import { act, cleanup, fireEvent, screen } from '@testing-library/react-native';

import { ApplicationStatusScreen } from '@/features/onboarding/ApplicationStatusScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleDocument, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();
const submitted = { ...sampleUser, fullName: 'Mehmet Kaya', submittedAt: '2026-10-25T10:00:00Z' };

function view(userOverrides: Record<string, unknown>, srcOverrides: Record<string, unknown> = {}) {
  const base = sampleOnboarding();
  return sampleOnboarding({
    user: { ...submitted, ...userOverrides },
    canEdit: false,
    missing: [],
    documents: [
      { ...base.documents[0], current: sampleDocument('driverLicense') },
      { ...base.documents[1], current: sampleDocument('src', srcOverrides) },
      base.documents[2],
    ],
  });
}

async function open(body: object) {
  await useAuthStore.getState().setSession(sampleSession());
  mockApi({ 'GET /me/onboarding': { status: 200, body } });
  await renderWithQuery(<ApplicationStatusScreen />);
}

describe('ApplicationStatusScreen (UC-07 adım 6–7)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows the documents under review', async () => {
    await open(view({}));

    expect(await screen.findByText('Belgelerin inceleniyor')).toBeTruthy();
    expect(screen.queryByText('İnceleniyor')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Belge cüzdanım/ }));
    expect(screen.getAllByText('İnceleniyor')).toHaveLength(2);
    expect(screen.queryByText('ADR belgesi')).toBeNull();
    // İnceleme sürerken de ana sayfaya dönülebilir (TC-50 bu düğmeyle devam eder).
    await fireEvent.press(screen.getByRole('button', { name: 'Ana sayfaya dön' }));
  });

  it('shows the rejection reason and leads back to the documents (7a)', async () => {
    await open(view({ status: 'rejected' }, { status: 'rejected', rejectionReason: 'Fotoğraf bulanık, belge numarası okunmuyor.' }));

    expect(await screen.findByText('Bir belgen düzeltilmeli')).toBeTruthy();
    expect(screen.getByText('Gerekçe: Fotoğraf bulanık, belge numarası okunmuyor.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Belgeleri düzelt' }));
    expect(router.replace).toHaveBeenCalledWith('/belgeler');
  });

  it('pulling down fetches the admin decision', async () => {
    await useAuthStore.getState().setSession(sampleSession());
    mockApi({
      'GET /me/onboarding': [
        { status: 200, body: view({}) },
        { status: 200, body: view({ status: 'active' }, { status: 'approved' }) },
      ],
    });
    await renderWithQuery(<ApplicationStatusScreen />);
    expect(await screen.findByText('Belgelerin inceleniyor')).toBeTruthy();

    await act(async () => {
      screen.getByTestId('screen-scroll').props.refreshControl.props.onRefresh();
    });

    expect(await screen.findByText('Hesabın aktif')).toBeTruthy();
  });

  it('shows an approved account', async () => {
    await open(view({ status: 'active' }, { status: 'approved' }));

    expect(await screen.findByText('Hesabın aktif')).toBeTruthy();
  });

  it('sends an unsubmitted application back to the documents', async () => {
    await open(sampleOnboarding());

    expect(await screen.findByText('redirect:/belgeler')).toBeTruthy();
  });
});
