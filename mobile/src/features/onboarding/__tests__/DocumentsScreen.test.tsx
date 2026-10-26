import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { takePhoto } from '@/features/onboarding/filePicker';
import { DocumentsScreen } from '@/features/onboarding/DocumentsScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleDocument, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());
jest.mock('@/features/onboarding/filePicker', () => {
  const actual = jest.requireActual('@/features/onboarding/filePicker');
  return { ...actual, takePhoto: jest.fn(), pickPhoto: jest.fn(), pickFile: jest.fn() };
});

const initial = useAuthStore.getState();
const photo = { uri: 'file:///cache/belge.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' };
const submitted = { ...sampleOnboarding(), canEdit: false, user: { ...sampleUser, fullName: 'Mehmet Kaya', submittedAt: '2026-10-25T10:00:00Z' } };

type Routes = Parameters<typeof mockApi>[0];

async function open(view: object, routes: Routes = {}) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({
    'GET /me/onboarding': { status: 200, body: view },
    'PUT /me/profile': { status: 200, body: view },
    'POST /me/documents/driverLicense': { status: 200, body: sampleDocument('driverLicense') },
    'POST /me/documents/src': { status: 200, body: sampleDocument('src', { validUntil: null }) },
    'POST /me/submit': { status: 200, body: submitted },
    ...routes,
  });
  await renderWithQuery(<DocumentsScreen />);
  await screen.findByText(/Kimlik ve belgelerin|Firma bilgilerin/);
  return fetchMock;
}

function calls(fetchMock: jest.Mock) {
  return fetchMock.mock.calls.map(([url, init]) => `${(init as { method?: string })?.method ?? 'GET'} ${new URL(url as string).pathname}`);
}

/** Ehliyet (tarih + iki yüz) ve SRC (süresiz + bir fotoğraf) taslaklarını doldurur. */
async function fillDriverDocuments() {
  jest.mocked(takePhoto).mockResolvedValue(photo);
  await fireEvent.changeText(screen.getByLabelText('Ad soyad'), 'Mehmet Kaya');
  await fireEvent.changeText(screen.getByLabelText('Sürücü belgesi (ehliyet) geçerlilik tarihi'), '14122035');
  for (let i = 0; i < 3; i++) {
    await fireEvent.press(screen.getAllByRole('button', { name: 'Fotoğraf çek' })[0]);
    await waitFor(() => expect(screen.getAllByText(/Fotoğraf seçildi/)).toHaveLength(i + 1));
  }
  await fireEvent.press(screen.getAllByRole('checkbox', { name: 'Süresiz' })[0]);
}

describe('DocumentsScreen (UC-07 adım 5–6)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('counts a half-filled required document as missing, not as something to clear', async () => {
    await open(sampleOnboarding());

    await fireEvent.changeText(screen.getByLabelText('Sürücü belgesi (ehliyet) geçerlilik tarihi'), '14122035');

    expect(screen.getByText('Göndermek için ad soyad, ehliyet ve SRC belgesi gerekli.')).toBeTruthy();
    expect(screen.queryByText(/Temizle"ye bas/)).toBeNull();
  });

  it('keeps a typed date when the keyboard closes right after the last digit', async () => {
    await open(sampleOnboarding());
    const input = screen.getByLabelText('ADR belgesi geçerlilik tarihi');

    // Son rakamla klavye kapanır; yazma ve kutudan çıkma olayı ekran yenilenmeden art arda gelir.
    await act(() => {
      input.props.onChangeText('14122035');
      input.props.onBlur();
    });

    expect(screen.getByLabelText('ADR belgesi geçerlilik tarihi').props.value).toBe('14.12.2035');
  });

  it('explains what is missing before anything is filled in', async () => {
    await open(sampleOnboarding());

    expect(screen.getByRole('button', { name: 'Onaya gönder' })).toBeDisabled();
    expect(screen.getByText('Göndermek için ad soyad, ehliyet ve SRC belgesi gerekli.')).toBeTruthy();
  });

  it('uploads the prepared documents and submits with one button', async () => {
    const fetchMock = await open(sampleOnboarding());

    await fillDriverDocuments();
    expect(screen.getAllByText('Hazır')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/basvuru'));
    expect(calls(fetchMock)).toEqual([
      'GET /me/onboarding',
      'PUT /me/profile',
      'POST /me/documents/driverLicense',
      'POST /me/documents/src',
      'POST /me/submit',
    ]);
    expect(useAuthStore.getState().user?.submittedAt).toBe('2026-10-25T10:00:00Z');
  });

  it('stops at a failed upload and shows the reason on that document', async () => {
    const fetchMock = await open(sampleOnboarding(), {
      'POST /me/documents/src': problem(503, 'service_unavailable', 'Dosya deposuna şu an ulaşılamıyor. Biraz sonra tekrar dene.'),
    });

    await fillDriverDocuments();
    await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }));

    expect(await screen.findByText('Dosya deposuna şu an ulaşılamıyor. Biraz sonra tekrar dene.')).toBeTruthy();
    expect(screen.getByText('Bir belge yüklenemedi; ayrıntı ilgili kartta. Düzeltip tekrar gönder.')).toBeTruthy();
    expect(calls(fetchMock)).not.toContain('POST /me/submit');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('blocks submitting while an optional document is half filled', async () => {
    await open(
      sampleOnboarding({
        user: { ...sampleUser, fullName: 'Mehmet Kaya' },
        documents: [
          { ...sampleOnboarding().documents[0], current: sampleDocument('driverLicense') },
          { ...sampleOnboarding().documents[1], current: sampleDocument('src') },
          sampleOnboarding().documents[2],
        ],
        missing: [],
      }),
    );
    expect(screen.getByRole('button', { name: 'Onaya gönder' })).toBeEnabled();

    await fireEvent.changeText(screen.getByLabelText('ADR belgesi geçerlilik tarihi'), '14122035');

    expect(screen.getByRole('button', { name: 'Onaya gönder' })).toBeDisabled();
    expect(screen.getByText('ADR belgesi isteğe bağlı: eksiklerini tamamla ya da "Temizle"ye bas.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Temizle' }));
    expect(screen.getByRole('button', { name: 'Onaya gönder' })).toBeEnabled();
  });

  it('shows why submitting failed', async () => {
    await open(sampleOnboarding(), { 'POST /me/submit': problem(400, 'validation', 'Göndermeden önce tamamla: SRC belgesi.') });

    await fillDriverDocuments();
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

    await fireEvent.changeText(screen.getByLabelText('Firma unvanı'), 'Uludağ Gıda A.Ş.');
    await fireEvent.changeText(screen.getByLabelText('Vergi kimlik numarası'), '12345678');
    expect(screen.getByText('Vergi numarası 10 haneli olmalı (8/10).')).toBeTruthy();

    // 10 hane ama son hane (kontrol hanesi) tutmuyor.
    await fireEvent.changeText(screen.getByLabelText('Vergi kimlik numarası'), '1234567891');
    expect(screen.getByText('Vergi numarası geçersiz; rakamları kontrol et.')).toBeTruthy();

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
