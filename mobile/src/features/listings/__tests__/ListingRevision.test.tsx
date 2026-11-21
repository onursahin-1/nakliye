import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { ListingView, Province } from '@/features/listings/api';
import { buildRevision, cancelReasonProblem, dayAndTime, draftFromListing } from '@/features/listings/editModel';
import { EditListingScreen } from '@/features/listings/EditListingScreen';
import { ListingDetailScreen } from '@/features/listings/ListingDetailScreen';
import { footerKind } from '@/features/matching/RequestFooter';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleListing, samplePlaces, sampleQuote, sampleSession } from '@/test/fetchMock';
import { sampleMyRequest } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

/** sampleListing: yükleme 29 Eki 08:00–12:00, teslim 30 Eki 08:00–17:00 (Türkiye saati). */
const FIXED_NOW = new Date('2026-10-27T06:00:00Z');
const REAL_TIMERS = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;
const initial = useAuthStore.getState();
const listing = () => sampleListing() as unknown as ListingView;
const places = () => samplePlaces() as unknown as Province[];

function bodyOf(fetchMock: jest.Mock, method: string, path: string) {
  const call = fetchMock.mock.calls.filter(([url, init]) => new URL(url as string).pathname === path && (init as RequestInit)?.method === method).pop();
  return call ? JSON.parse((call[1] as { body: string }).body) : undefined;
}

describe('UC-09 düzenleme modeli', () => {
  it('turns an ISO time into the form’s day and hour (Turkey time)', () => {
    expect(dayAndTime('2026-10-29T05:00:00Z', FIXED_NOW)).toEqual({ day: 2, time: '08:00' });
    expect(dayAndTime('2026-10-27T21:30:00Z', FIXED_NOW)).toEqual({ day: 1, time: '00:30' });
  });

  it('fills the form from the listing, keeping the places', () => {
    const draft = draftFromListing(listing(), places(), FIXED_NOW);

    expect(draft.pickup).toMatchObject({ provinceCode: 16, districtId: 1612, address: 'OSB 1. Cadde 12', day: 2, from: '08:00', to: '12:00' });
    expect(draft.delivery).toMatchObject({ districtId: 622, day: 3, from: '08:00', to: '17:00' });
    expect(draft).toMatchObject({ cargo: 'dryFood', weight: '18', pallets: '33', trailer: 'curtainsider', adr: false, freight: '18.500' });
  });

  it('sends only times, cargo and freight', () => {
    const draft = { ...draftFromListing(listing(), places(), FIXED_NOW), freight: '21.000' };

    expect(buildRevision(draft, FIXED_NOW)).toEqual({
      pickupFrom: '2026-10-29T08:00:00+03:00',
      pickupTo: '2026-10-29T12:00:00+03:00',
      deliveryFrom: '2026-10-30T08:00:00+03:00',
      deliveryTo: '2026-10-30T17:00:00+03:00',
      cargo: { cargoType: 'dryFood', weightTons: 18, palletCount: 33, requiredTrailer: 'curtainsider', adrClass: null },
      freight: 21000,
    });
  });

  it('asks for a cancel reason of 5 to 300 characters', () => {
    expect(cancelReasonProblem('1234')).not.toBeNull();
    expect(cancelReasonProblem('  12345  ')).toBeNull();
    expect(cancelReasonProblem('a'.repeat(300))).toBeNull();
    expect(cancelReasonProblem('a'.repeat(301))).not.toBeNull();
  });

  it('lets the driver send again after the listing changed, but not after it was cancelled', () => {
    expect(footerKind(sampleMyRequest({ status: 'superseded' }), true)).toBe('open');
    expect(footerKind(sampleMyRequest({ status: 'listingCancelled' }), true)).toBe('cancelled');
  });
});

describe('UC-09 ekranları', () => {
  beforeEach(async () => {
    jest.useFakeTimers({ now: FIXED_NOW, doNotFake: [...REAL_TIMERS] });
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shipper opens the edit form from the listing', async () => {
    mockApi({ 'GET /me/listings': { status: 200, body: [sampleListing()] }, 'GET /listings/listing-1/requests': { status: 200, body: [] } });
    await renderWithQuery(<ListingDetailScreen id="listing-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Düzenle' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/ilan/duzenle/[id]', params: { id: 'listing-1' } });
  });

  it('shipper cancels with a reason; a short reason is refused first', async () => {
    const fetchMock = mockApi({
      'GET /me/listings': { status: 200, body: [sampleListing()] },
      'GET /listings/listing-1/requests': { status: 200, body: [] },
      'POST /listings/listing-1/cancel': { status: 200, body: sampleListing({ status: 'cancelled', cancelReason: 'Müşteri vazgeçti.' }) },
    });
    await renderWithQuery(<ListingDetailScreen id="listing-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'İlanı iptal et' }));
    await fireEvent.changeText(screen.getByLabelText('İptal gerekçesi'), 'Yok');
    await fireEvent.press(screen.getAllByRole('button', { name: 'İlanı iptal et' })[0]);
    expect(screen.getByText('İptal gerekçesini yaz (en az 5 karakter).')).toBeTruthy();
    expect(bodyOf(fetchMock, 'POST', '/listings/listing-1/cancel')).toBeUndefined();

    await fireEvent.changeText(screen.getByLabelText('İptal gerekçesi'), ' Müşteri vazgeçti. ');
    await fireEvent.press(screen.getAllByRole('button', { name: 'İlanı iptal et' })[0]);

    expect(await screen.findByRole('button', { name: 'Düzenle' })).toBeTruthy();
    expect(bodyOf(fetchMock, 'POST', '/listings/listing-1/cancel')).toEqual({ reason: 'Müşteri vazgeçti.' });
  });

  it('shows the cancel reason and no actions on a cancelled listing', async () => {
    mockApi({ 'GET /me/listings': { status: 200, body: [sampleListing({ status: 'cancelled', cancelReason: 'Müşteri vazgeçti.' })] } });
    await renderWithQuery(<ListingDetailScreen id="listing-1" />);

    expect(await screen.findByText('Gerekçe: Müşteri vazgeçti.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Düzenle' })).toBeNull();
  });

  it('saves a new freight through the three steps', async () => {
    const fetchMock = mockApi({
      'GET /places': { status: 200, body: samplePlaces() },
      'GET /me/listings': { status: 200, body: [sampleListing()] },
      'POST /listings/quote': { status: 200, body: sampleQuote() },
      'PUT /listings/listing-1': { status: 200, body: { listing: sampleListing({ freight: 21000, revisedAt: '2026-10-27T06:05:00Z' }), belowSuggested: false } },
    });
    await renderWithQuery(<EditListingScreen id="listing-1" />);

    expect(await screen.findByText('Ne zaman?')).toBeTruthy();
    expect(screen.getByText('Bursa, Nilüfer → Ankara, Sincan · yerler değişmez')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Yük bilgileri' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Devam: Navlun' }));
    await fireEvent.changeText(screen.getByLabelText('Navlun (TL)'), '21000');
    await fireEvent.press(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));

    await screen.findByText('Ne kadar ödeyeceksin?');
    const sent = bodyOf(fetchMock, 'PUT', '/listings/listing-1');
    expect(sent).toMatchObject({ pickupFrom: '2026-10-29T08:00:00+03:00', freight: 21000 });
    expect(sent.cargo).toMatchObject({ weightTons: 18, palletCount: 33 });
  });
});
