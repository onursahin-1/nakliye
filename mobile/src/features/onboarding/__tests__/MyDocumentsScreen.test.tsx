import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { takePhoto } from '@/features/onboarding/filePicker';
import { MyDocumentsScreen } from '@/features/onboarding/MyDocumentsScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleDocument, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());
jest.mock('@/features/onboarding/filePicker', () => {
  const actual = jest.requireActual('@/features/onboarding/filePicker');
  return { ...actual, takePhoto: jest.fn(), pickPhoto: jest.fn(), pickFile: jest.fn() };
});

const initial = useAuthStore.getState();
const photo = { uri: 'file:///cache/adr.jpg', name: 'adr.jpg', mimeType: 'image/jpeg' };
const [license, src, adr] = sampleOnboarding().documents;

/** Aktif şoför: ehliyeti onaylı ama süresi dolmuş, SRC onaylı, ADR hiç yüklenmemiş. */
function activeDriver(overrides: Record<string, unknown> = {}) {
  return sampleOnboarding({
    user: { ...sampleUser, status: 'active', fullName: 'Mehmet Kaya', submittedAt: '2026-01-10T10:00:00Z' },
    canEdit: false,
    missing: [],
    documents: [
      { ...license, current: sampleDocument('driverLicense', { status: 'approved', validUntil: '2026-01-31' }), canUpload: true },
      { ...src, current: sampleDocument('src', { status: 'approved', validUntil: '2030-05-01' }), canUpload: false },
      { ...adr, current: null, canUpload: true },
    ],
    ...overrides,
  });
}

async function open(view: object, routes: Parameters<typeof mockApi>[0] = {}) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({ 'GET /me/onboarding': { status: 200, body: view }, ...routes });
  await renderWithQuery(<MyDocumentsScreen />);
  await screen.findByText('Belge cüzdanım');
  return fetchMock;
}

async function prepareAdr() {
  jest.mocked(takePhoto).mockResolvedValue(photo);
  await fireEvent.press(screen.getByTestId('wallet-adr'));
  await fireEvent.changeText(screen.getByLabelText('ADR belgesi geçerlilik tarihi'), '03022027');
  await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
  await screen.findByText('Fotoğraf seçildi');
}

describe('MyDocumentsScreen (UC-01 4a)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows which documents can be uploaded again', async () => {
    await open(activeDriver());

    expect(screen.getByText('Süresi doldu')).toBeTruthy();
    // Süresi dolan onaylı belge yenilenebilir; geçerli onaylı belge değiştirilemez.
    // Açılışta ilk yenilenebilir belge (süresi dolan ehliyet) öne gelir.
    expect(screen.getByTestId('wallet-driverLicense')).toBeSelected();
    expect(screen.getAllByRole('button', { name: 'Değiştir' })).toHaveLength(1);
    expect(screen.getByLabelText('Ehliyet geçerlilik: süresi doldu · 31.01.2026')).toBeTruthy();

    // Geçerli onaylı SRC öne gelince değiştirilemez.
    await fireEvent.press(screen.getByTestId('wallet-src'));
    expect(screen.queryByRole('button', { name: 'Değiştir' })).toBeNull();

    await fireEvent.press(screen.getByTestId('wallet-adr'));
    expect(screen.getByLabelText('ADR belgesi geçerlilik tarihi')).toBeTruthy();
    expect(screen.getByLabelText('ADR belgesi geçerlilik: yok')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Onaya gönder' })).toBeNull();
  });

  it('sends a single document for review and keeps the account open', async () => {
    const pendingAdr = sampleDocument('adr', { validUntil: '2027-02-03' });
    const after = activeDriver({
      documents: [...activeDriver().documents.slice(0, 2), { ...adr, current: pendingAdr, canUpload: false }],
    });
    const fetchMock = await open(activeDriver(), {
      'GET /me/onboarding': [
        { status: 200, body: activeDriver() },
        { status: 200, body: after },
      ],
      'POST /me/documents/adr': { status: 200, body: pendingAdr },
    });

    await prepareAdr();
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    expect(await screen.findByTestId('upload-sent')).toBeTruthy();
    expect(screen.getByText('ADR belgesi onaya gönderildi. Sonucu bu ekranda görürsün.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('İnceleniyor')).toBeTruthy());
    const paths = fetchMock.mock.calls.map(([url, init]) => `${(init as { method?: string })?.method ?? 'GET'} ${new URL(url as string).pathname}`);
    expect(paths).toContain('POST /me/documents/adr');
    expect(paths).not.toContain('POST /me/submit');
  });

  it('shows the server error on the card', async () => {
    await open(activeDriver(), {
      'POST /me/documents/adr': problem(400, 'validation', 'Bu belge zaten inceleniyor.'),
    });

    await prepareAdr();
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    expect(await screen.findByText('Bu belge zaten inceleniyor.')).toBeTruthy();
  });
});
