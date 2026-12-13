import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { createQueryClient } from '@/api/queryClient';

import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { MyRequestsScreen } from '@/features/matching/MyRequestsScreen';
import { ListingRequests } from '@/features/matching/ListingRequests';
import { RequestFooter } from '@/features/matching/RequestFooter';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

import { sampleJob, sampleListingRequest, sampleMyRequest } from '@/test/matchingSamples';
import { SUCCESS_HOLD_MS } from '@/ui/components';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

describe('UC-04 ekranları', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('driver sends a request, sees it pending and can withdraw it', async () => {
    const fetchMock = mockApi({
      'GET /me/requests': [{ status: 200, body: [] }, { status: 200, body: [sampleMyRequest()] }],
      'POST /market/listings/market-1/requests': { status: 201, body: sampleMyRequest() },
      'POST /me/requests/request-1/withdraw': { status: 204 },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    await fireEvent.press(await screen.findByRole('button', { name: 'İşi al' }));

    // Önce onay animasyonu: buton "Talep gönderildi" dairesine döner; liste yenilense de bölüm yerinde kalır.
    expect(await screen.findByLabelText('Talep gönderildi')).toBeTruthy();
    expect(screen.queryByText(/Talebin işverene iletildi/)).toBeNull();
    // Animasyon bitince (SUCCESS_HOLD_MS) bekleyen talep bölümü gelir.
    expect(await screen.findByText(/Talebin işverene iletildi/, {}, { timeout: SUCCESS_HOLD_MS + 1000 })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Talebi geri çek' }));
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/me/requests/request-1/withdraw') && init?.method === 'POST')).toBe(true);
  });

  it('shows the server’s reason when the request is refused', async () => {
    mockApi({
      'GET /me/requests': { status: 200, body: [] },
      'POST /market/listings/market-1/requests': { status: 409, body: { status: 409, code: 'conflict', detail: 'Bu tarihlerde başka bir işin var.' } },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    await fireEvent.press(await screen.findByRole('button', { name: 'İşi al' }));

    expect(await screen.findByText('Bu tarihlerde başka bir işin var.')).toBeTruthy();
  });

  it('H22: "Taleplerim" opens with the current list even if a fresh copy is cached', async () => {
    // Talep gönderilirken çekilen liste önbellekte (30 sn taze); işveren hemen onayladı.
    const client = createQueryClient();
    client.setQueryData(['matching', 'myRequests'], [sampleMyRequest({ status: 'pending', jobId: null })]);
    mockApi({ 'GET /me/requests': { status: 200, body: [sampleMyRequest({ status: 'accepted', jobId: 'job-1' })] } });
    try {
      await render(
        <QueryClientProvider client={client}>
          <MyRequestsScreen />
        </QueryClientProvider>,
      );

      expect(await screen.findByText('İşi açmak için dokun')).toBeTruthy();
    } finally {
      // Uygulamanın gerçek istemcisi 30 sn'lik yenileme zamanlayıcısı kurar; test düşse de Jest açık kalmasın.
      await cleanup();
      client.clear();
    }
  });

  it('opens the job once the shipper approved', async () => {
    mockApi({ 'GET /me/requests': { status: 200, body: [sampleMyRequest({ status: 'accepted', jobId: 'job-1' })] } });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    await fireEvent.press(await screen.findByRole('button', { name: 'İşi aç' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-1' } });
  });

  it('shipper approves a request only after confirming', async () => {
    const fetchMock = mockApi({
      'GET /listings/listing-1/requests': { status: 200, body: [sampleListingRequest()] },
      'POST /listings/listing-1/requests/request-1/approve': { status: 200, body: sampleJob() },
      'GET /me/listings': { status: 200, body: [] },
      'GET /me/jobs': { status: 200, body: [] },
    });
    await renderWithQuery(<ListingRequests listingId="listing-1" status="published" />);

    expect(await screen.findByText('Mehmet Demir')).toBeTruthy();
    expect(screen.getByText('Tenteli dorse · 26 t')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Kabul et' }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/approve'))).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Evet, bu şoförle eşleş' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-1' } });
  });

  it('history titles a remark by its note instead of repeating the status', async () => {
    const events = [
      { id: 'event-1', status: 'matched' as const, at: '2026-11-10T09:30:00Z', actor: 'shipper' as const, hasPhoto: false, note: null },
      { id: 'event-2', status: 'matched' as const, at: '2026-11-11T05:00:00Z', actor: 'driver' as const, hasPhoto: false, note: 'Şoför yükleme noktasına vardı.' },
      { id: 'event-3', status: 'loaded' as const, at: '2026-11-11T06:00:00Z', actor: 'driver' as const, hasPhoto: false, note: 'Çevrimdışı kaydedildi; sunucuya 11 Kas 09:30 ulaştı.' },
    ];
    mockApi({ 'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'loaded', events }) } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('Şoför yükleme noktasına vardı.')).toBeTruthy();
    expect(screen.getAllByText('Eşleşti')).toHaveLength(1);
    // Durumu değiştiren adımın notu başlığın altında kalır.
    expect(screen.getByText('Çevrimdışı kaydedildi; sunucuya 11 Kas 09:30 ulaştı.')).toBeTruthy();
  });

  it('job screen shows both contacts and the full address', async () => {
    mockApi({ 'GET /jobs/job-1': { status: 200, body: sampleJob() } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    // "Eşleşti" hem üstteki durum kartında hem de işin geçmişinde (UC-12) yazar.
    expect(await screen.findAllByText('Eşleşti')).toHaveLength(2);
    expect(screen.getByText('+90 532 999 88 77')).toBeTruthy();
    expect(screen.getByText('+90 532 111 22 33')).toBeTruthy();
    expect(screen.getByText('Nilüfer OSB, Kayapa Cd. 12')).toBeTruthy();
    expect(screen.getByText('Yetkili: Elif Arslan')).toBeTruthy();
  });
});
