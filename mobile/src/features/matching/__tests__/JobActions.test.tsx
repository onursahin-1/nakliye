import { onlineManager } from '@tanstack/react-query';
import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { flushOfflineSteps, useOfflineQueue } from '@/features/matching/offlineQueue';
import { sendQueuedStep } from '@/features/matching/useMatching';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const ME = '6f1c2c1e-0000-4000-8000-000000000001';
const initial = useAuthStore.getState();

function asDriver(overrides: Parameters<typeof sampleJob>[0] = {}) {
  return sampleJob({ driver: { id: ME, name: 'Mehmet Demir', contactName: null, phone: '+905321112233' }, ...overrides });
}

function posted(fetchMock: jest.Mock, path: string) {
  return fetchMock.mock.calls.some(([url, init]) => String(url).endsWith(path) && (init as RequestInit | undefined)?.method === 'POST');
}

describe('UC-05 iş adımları', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    useOfflineQueue.setState({ items: [], failures: [], loaded: true });
    jest.clearAllMocks();
  });

  it('H24: the step is queued even when the app knows it is offline (it must not wait for the network)', async () => {
    // Web'de tarayıcı "çevrimdışı" deyince TanStack Query istekleri duraklatıyordu; kuyruk hiç devreye girmiyordu.
    mockApi({ 'GET /jobs/job-1': { status: 200, body: asDriver({ status: 'loaded' }) } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);
    const button = await screen.findByRole('button', { name: 'Yola çıktım' });
    onlineManager.setOnline(false);
    try {
      await fireEvent.press(button);

      expect(await screen.findByText(/Bağlantı yok\. Cihazda bekleyen adımlar: Yola çıktım/)).toBeTruthy();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('UC-12 4a: without a connection the step waits on the phone and is sent later with its time', async () => {
    // POST yanıtı tanımlı değil: istek ağ hatası verir (bağlantı yok).
    mockApi({ 'GET /jobs/job-1': { status: 200, body: asDriver({ status: 'loaded' }) } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Yola çıktım' }));

    expect(await screen.findByText(/Bağlantı yok\. Cihazda bekleyen adımlar: Yola çıktım/)).toBeTruthy();
    expect(screen.getByText('Teslim edince teslim fotoğrafını ekle.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yola çıktım' })).toBeNull();
    const [queued] = useOfflineQueue.getState().items;

    const fetchMock = mockApi({ 'POST /jobs/job-1/in-transit': { status: 200, body: asDriver({ status: 'inTransit' }) } });
    await flushOfflineSteps(ME, sendQueuedStep, jest.fn());

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain(`/jobs/job-1/in-transit?occurredAt=${encodeURIComponent(queued.occurredAt)}`);
    expect(useOfflineQueue.getState().items).toEqual([]);
  });

  it('driver is asked for a loading photo after reporting arrival', async () => {
    mockApi({ 'GET /jobs/job-1': { status: 200, body: asDriver({ arrivedAtPickupAt: '2026-11-11T05:10:00Z' }) } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('Yükleme bitince yüklenmiş aracın fotoğrafını ekle.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();
    expect(screen.getByText('İŞİN GEÇMİŞİ')).toBeTruthy();
  });

  it('driver marks the departure once loaded', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: asDriver({ status: 'loaded' }) },
      'POST /jobs/job-1/in-transit': { status: 200, body: asDriver({ status: 'inTransit' }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Yola çıktım' }));

    expect(posted(fetchMock, '/jobs/job-1/in-transit')).toBe(true);
    expect(await screen.findByText('Teslim edince teslim fotoğrafını ekle.')).toBeTruthy();
  });

  it('shipper confirms the delivery and the job completes', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'delivered', autoConfirmAt: '2026-11-12T09:30:00Z' }) },
      'POST /jobs/job-1/confirm': { status: 200, body: sampleJob({ status: 'completed' }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText(/otomatik onaylanır/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Teslimi onayla' }));

    expect(posted(fetchMock, '/jobs/job-1/confirm')).toBe(true);
    expect(await screen.findByText('İş tamamlandı; ödeme şoföre aktarıldı.')).toBeTruthy();
  });

  it('shipper can dispute only with a short explanation', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'delivered' }) },
      'POST /jobs/job-1/dispute': { status: 200, body: sampleJob({ status: 'disputed' }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Sorun var, itiraz et' }));
    expect(screen.getByRole('button', { name: 'İtirazı gönder' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Gecikme' }));
    await fireEvent.changeText(screen.getByLabelText('Ne oldu?'), 'Teslim bir gün geç yapıldı.');
    await fireEvent.press(screen.getByRole('button', { name: 'İtirazı gönder' }));

    expect(posted(fetchMock, '/jobs/job-1/dispute')).toBe(true);
    expect(await screen.findByText('İtiraz incelemede; ödeme yönetici kararına kadar emanette.')).toBeTruthy();
  });
});
