import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { Candidate } from '@/features/matching/api';
import { CandidatesScreen } from '@/features/matching/CandidatesScreen';
import { ListingRequests } from '@/features/matching/ListingRequests';
import { footerKind, RequestFooter } from '@/features/matching/RequestFooter';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { sampleJob, sampleListingRequest, sampleMyRequest } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    driverId: 'driver-1',
    name: 'Mehmet Demir',
    trailer: 'curtainsider',
    capacityTons: 26,
    rating: 4.8,
    ratingCount: 12,
    requestId: null,
    requestStatus: null,
    requestDirection: null,
    ...overrides,
  };
}

const offer = sampleMyRequest({ id: 'offer-1', listingId: 'market-1', direction: 'shipperOffer' });

function posted(fetchMock: jest.Mock, path: string) {
  return fetchMock.mock.calls.find(([url, init]) => String(url).endsWith(path) && (init as RequestInit | undefined)?.method === 'POST');
}

describe('UC-10 teklif', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('treats a pending shipper offer differently from the driver’s own request', () => {
    expect(footerKind(offer, true)).toBe('offer');
    expect(footerKind(offer, false)).toBe('offer');
    expect(footerKind(sampleMyRequest(), true)).toBe('pending');
  });

  it('driver accepts an offer after confirming and the job opens', async () => {
    const fetchMock = mockApi({
      'GET /me/requests': { status: 200, body: [offer] },
      'POST /me/offers/offer-1/accept': { status: 200, body: sampleJob({ id: 'job-9' }) },
      'GET /me/jobs': { status: 200, body: [] },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    expect(await screen.findByText(/Kuzey Lojistik Ltd\. Şti\. bu iş için sana teklif gönderdi/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Teklifi kabul et' }));
    expect(posted(fetchMock, '/accept')).toBeUndefined();
    await fireEvent.press(screen.getByRole('button', { name: 'Evet, işi alıyorum' }));

    expect(posted(fetchMock, '/me/offers/offer-1/accept')).toBeTruthy();
    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-9' } });
  });

  it('H28: when the connection drops while accepting, the driver sees why, stays on the offer and can try again', async () => {
    const dropped = () => {
      throw new TypeError('Network request failed');
    };
    const fetchMock = mockApi({
      'GET /me/requests': { status: 200, body: [offer] },
      // İlk deneme bağlantı koptuğu için yanıt alamaz; ikinci deneme (sunucu aynı işi döndürür) başarılı olur.
      'POST /me/offers/offer-1/accept': [dropped, { status: 200, body: sampleJob({ id: 'job-9' }) }],
      'GET /me/jobs': { status: 200, body: [] },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Teklifi kabul et' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Evet, işi alıyorum' }));

    expect(await screen.findByText(/Sunucuya ulaşılamıyor/)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Evet, işi alıyorum' }));

    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me/offers/offer-1/accept'))).toHaveLength(2);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-9' } });
  });

  it('driver declines an offer (6a)', async () => {
    const fetchMock = mockApi({
      'GET /me/requests': { status: 200, body: [offer] },
      'POST /me/offers/offer-1/decline': { status: 204 },
      'GET /me/jobs': { status: 200, body: [] },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Reddet' }));

    expect(posted(fetchMock, '/me/offers/offer-1/decline')).toBeTruthy();
  });

  it('shipper sends an offer to a fitting driver', async () => {
    let sent: unknown = null;
    mockApi({
      'GET /listings/listing-1/candidates': [
        { status: 200, body: [candidate(), candidate({ driverId: 'driver-2', name: 'Hasan Yıldız', rating: null, ratingCount: 0, requestStatus: 'pending', requestDirection: 'driverRequest' })] },
        { status: 200, body: [candidate({ requestId: 'offer-1', requestStatus: 'pending', requestDirection: 'shipperOffer' })] },
      ],
      'POST /listings/listing-1/offers': (body) => {
        sent = body;
        return { status: 200, body: candidate({ requestId: 'offer-1', requestStatus: 'pending', requestDirection: 'shipperOffer' }) };
      },
      'GET /listings/listing-1/requests': { status: 200, body: [] },
      'GET /me/listings': { status: 200, body: [] },
    });
    await renderWithQuery(<CandidatesScreen listingId="listing-1" />);

    // Boş ve uygun şoför: puan, kapasite ve dorse; talep gönderen şoför üstte onaylanabilir.
    expect(await screen.findByText('BOŞ VE UYGUN · 1')).toBeTruthy();
    expect(screen.getByText('4,8★')).toBeTruthy();
    expect(screen.getByText('12 puan')).toBeTruthy();
    expect(screen.getByText('26 t')).toBeTruthy();
    expect(screen.getByText('Tenteli')).toBeTruthy();
    expect(screen.getByText('TALEP GÖNDERDİ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hasan Yıldız talebini onayla' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Teklif gönder' })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Teklif gönder' }));

    expect(sent).toEqual({ driverId: 'driver-1' });
    expect(await screen.findByText('TEKLİFİN GİTTİ')).toBeTruthy();
  });

  it('shipper approves a driver’s request from the top and the job opens', async () => {
    const fetchMock = mockApi({
      'GET /listings/listing-1/candidates': {
        status: 200,
        body: [candidate({ driverId: 'driver-2', name: 'Hasan Yıldız', requestId: 'request-2', requestStatus: 'pending', requestDirection: 'driverRequest' })],
      },
      'GET /listings/listing-1/requests': { status: 200, body: [] },
      'GET /me/listings': { status: 200, body: [] },
      'POST /listings/listing-1/requests/request-2/approve': { status: 200, body: sampleJob({ id: 'job-9' }) },
    });
    await renderWithQuery(<CandidatesScreen listingId="listing-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Hasan Yıldız talebini onayla' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-9' } }));
    expect(posted(fetchMock, '/listings/listing-1/requests/request-2/approve')).toBeTruthy();
  });

  it('suggests raising the freight when no driver fits (2a)', async () => {
    mockApi({
      'GET /listings/listing-1/candidates': { status: 200, body: [] },
      'GET /listings/listing-1/requests': { status: 200, body: [] },
      'GET /me/listings': { status: 200, body: [] },
    });
    await renderWithQuery(<CandidatesScreen listingId="listing-1" />);

    expect(await screen.findByText('Şu an uygun şoför yok')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'İlanı düzenle' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ilan/duzenle/[id]', params: { id: 'listing-1' } });
  });

  it('shows the shipper’s own offer without approve buttons', async () => {
    mockApi({
      'GET /listings/listing-1/requests': { status: 200, body: [sampleListingRequest({ direction: 'shipperOffer' })] },
    });
    await renderWithQuery(<ListingRequests listingId="listing-1" status="published" />);

    expect(await screen.findByText(/Teklifin gönderildi/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kabul et' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Uygun şoförleri gör ve teklif gönder' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ilan/soforler/[id]', params: { id: 'listing-1' } });
  });
});
