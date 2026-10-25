import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DocumentsScreen } from '@/features/onboarding/DocumentsScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleDocument, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

const readyDriver = sampleOnboarding({
  documents: [
    { ...sampleOnboarding().documents[0], current: sampleDocument('driverLicense') },
    { ...sampleOnboarding().documents[1], current: sampleDocument('src') },
    sampleOnboarding().documents[2],
  ],
  missing: ['fullName'],
});

async function open(view: object) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({
    'GET /me/onboarding': { status: 200, body: view },
    'PUT /me/profile': { status: 200, body: view },
    'POST /me/submit': {
      status: 200,
      body: { ...view, canEdit: false, user: { ...sampleUser, fullName: 'Mehmet Kaya', submittedAt: '2026-10-25T10:00:00Z' } },
    },
  });
  await renderWithQuery(<DocumentsScreen />);
  await screen.findByText(/Kimlik ve belgelerin|Firma bilgilerin/);
  return fetchMock;
}

describe('DocumentsScreen (UC-07 adım 5–6)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('lists the driver documents and explains what is missing', async () => {
    await open(sampleOnboarding());

    expect(screen.getByText('Sürücü belgesi (ehliyet)')).toBeTruthy();
    expect(screen.getByText('SRC belgesi')).toBeTruthy();
    expect(screen.getByText('İsteğe bağlı')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Onaya gönder' })).toBeDisabled();
    expect(screen.getByText('Göndermek için ad soyad, ehliyet ve SRC belgesi gerekli.')).toBeTruthy();
  });

  it('saves the name, submits and opens the status screen', async () => {
    const fetchMock = await open(readyDriver);

    await fireEvent.changeText(screen.getByLabelText('Ad soyad'), 'Mehmet Kaya');
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/basvuru'));
    const calls = fetchMock.mock.calls.map(([url, init]) => `${(init as { method?: string })?.method ?? 'GET'} ${new URL(url as string).pathname}`);
    expect(calls).toEqual(['GET /me/onboarding', 'PUT /me/profile', 'POST /me/submit']);
    expect(JSON.parse((fetchMock.mock.calls[1][1] as { body: string }).body)).toEqual({ fullName: 'Mehmet Kaya' });
    expect(useAuthStore.getState().user?.submittedAt).toBe('2026-10-25T10:00:00Z');
  });

  it('shows why submitting failed', async () => {
    await open(readyDriver);
    mockApi({
      'PUT /me/profile': { status: 200, body: readyDriver },
      'POST /me/submit': problem(400, 'validation', 'Göndermeden önce tamamla: SRC belgesi.'),
    });

    await fireEvent.changeText(screen.getByLabelText('Ad soyad'), 'Mehmet Kaya');
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    expect(await screen.findByText('Göndermeden önce tamamla: SRC belgesi.')).toBeTruthy();
  });

  it('asks a shipper for company details and a 10-digit tax number', async () => {
    const shipper = sampleOnboarding({
      user: { ...sampleUser, role: 'shipper' },
      documents: [
        {
          type: 'taxCertificate',
          required: true,
          minFiles: 1,
          maxFiles: 2,
          asksValidity: false,
          validityRequired: false,
          current: sampleDocument('taxCertificate', { validUntil: null }),
        },
      ],
      missing: ['fullName', 'company'],
    });
    const fetchMock = await open(shipper);

    expect(screen.getByText('Vergi levhası')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Firma unvanı'), 'Uludağ Gıda A.Ş.');
    await fireEvent.changeText(screen.getByLabelText('Vergi kimlik numarası'), '12345678');
    expect(screen.getByText('Vergi numarası 10 haneli olmalı (8/10).')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Vergi kimlik numarası'), '1234567890');
    await fireEvent.changeText(screen.getByLabelText('Yetkili kişi'), 'Ayşe Demir');
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/basvuru'));
    expect(JSON.parse((fetchMock.mock.calls[1][1] as { body: string }).body)).toEqual({
      fullName: 'Ayşe Demir',
      companyName: 'Uludağ Gıda A.Ş.',
      taxNumber: '1234567890',
    });
  });

  it('goes to the status screen while the application is under review', async () => {
    await useAuthStore.getState().setSession(sampleSession());
    mockApi({ 'GET /me/onboarding': { status: 200, body: sampleOnboarding({ canEdit: false }) } });

    await renderWithQuery(<DocumentsScreen />);

    expect(await screen.findByText('redirect:/basvuru')).toBeTruthy();
  });
});
