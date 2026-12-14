import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { MyDocumentsScreen } from '@/features/onboarding/MyDocumentsScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleDocument, sampleOnboarding, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

// Telefonda dosya geçici klasöre yazılıp sistemin önizlemesiyle açılır; testte yazılan dosya ve önizleme kaydedilir.
const mockWritten: { uri: string; bytes: Uint8Array; previewed: boolean }[] = [];
jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;

    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }

    create() {}

    write(bytes: Uint8Array) {
      mockWritten.push({ uri: this.uri, bytes, previewed: false });
      return Promise.resolve();
    }

    preview() {
      const entry = mockWritten.find((item) => item.uri === this.uri);
      if (entry) entry.previewed = true;
      return Promise.resolve();
    }
  }
  return { File: MockFile, Paths: { cache: { uri: 'file:///cache' } } };
});

const initial = useAuthStore.getState();

/** Aktif işveren: vergi levhası (PDF) onaylı. */
function activeShipper() {
  return sampleOnboarding({
    user: { ...sampleUser, role: 'shipper', status: 'active', fullName: 'Ayşe Demir', submittedAt: '2026-10-25T10:00:00Z' },
    company: { name: 'Demir Lojistik', taxNumber: '1234567890' },
    canEdit: false,
    missing: [],
    documents: [
      {
        type: 'taxCertificate',
        required: true,
        minFiles: 1,
        maxFiles: 2,
        asksValidity: false,
        validityRequired: false,
        current: sampleDocument('taxCertificate', { status: 'approved', validUntil: null, reviewedAt: '2026-10-27T09:00:00Z' }),
        canUpload: false,
      },
    ],
  });
}

async function open(routes: Parameters<typeof mockApi>[0]) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({ 'GET /me/onboarding': { status: 200, body: activeShipper() }, ...routes });
  await renderWithQuery(<MyDocumentsScreen />);
  await screen.findByText('Belge cüzdanım');
  return fetchMock;
}

describe('Belge dosyasını görüntüleme', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    mockWritten.length = 0;
  });

  it('shows the approval with its dates and opens the approved document', async () => {
    const fetchMock = await open({
      'GET /me/documents/doc-taxCertificate/files/0': { status: 200, body: '%PDF-1.7', headers: { 'content-type': 'application/pdf' } },
    });

    expect(screen.getByText('Onaylandı')).toBeTruthy();
    expect(screen.getByText('Yüklendi 25.10.2026 · Onaylandı 27.10.2026')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Vergi levhası: belgeyi aç' }));

    expect(await screen.findByText('Belgeyi aç')).toBeTruthy();
    expect(mockWritten).toHaveLength(1);
    expect(mockWritten[0].uri).toBe('file:///cache/belge-doc-taxCertificate-0.pdf');
    expect(mockWritten[0].previewed).toBe(true);
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).includes('/files/0'))!;
    expect((init as { headers: Record<string, string> }).headers.Authorization).toBe('Bearer access-1');
  });

  it('opens the file in a new browser tab on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    // Geçici blob adresi bir dakika sonra serbest bırakılır; zamanlayıcı testte sahte saatle beklenmeden kapatılır.
    jest.useFakeTimers();
    const tab = { location: { href: '' }, close: jest.fn() };
    const windowOpen = jest.fn(() => tab);
    Object.assign(globalThis, { window: Object.assign(globalThis.window ?? {}, { open: windowOpen }) });
    const createObjectURL = jest.fn(() => 'blob:belge');
    Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
    await open({
      'GET /me/documents/doc-taxCertificate/files/0': { status: 200, body: '%PDF-1.7', headers: { 'content-type': 'application/pdf' } },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Vergi levhası: belgeyi aç' }));

    await waitFor(() => expect(tab.location.href).toBe('blob:belge'));
    expect(windowOpen).toHaveBeenCalledWith('', '_blank');
    expect(mockWritten).toHaveLength(0);
    jest.runOnlyPendingTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:belge');
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('explains on the card when the file cannot be opened', async () => {
    await open({ 'GET /me/documents/doc-taxCertificate/files/0': problem(404, 'not_found', 'Dosya bulunamadı.') });

    await fireEvent.press(screen.getByRole('button', { name: 'Vergi levhası: belgeyi aç' }));

    expect(await screen.findByText('Dosya bulunamadı.')).toBeTruthy();
    expect(mockWritten).toHaveLength(0);
  });
});
