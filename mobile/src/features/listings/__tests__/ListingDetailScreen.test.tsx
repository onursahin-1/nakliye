import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { ListingDetailScreen } from '@/features/listings/ListingDetailScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleListing, sampleSession } from '@/test/fetchMock';
import { sampleListingRequest } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

async function open(id: string, listings: object[], requests: object[] = []) {
  await useAuthStore.getState().setSession(sampleSession());
  mockApi({ 'GET /me/listings': { status: 200, body: listings }, [`GET /listings/${id}/requests`]: { status: 200, body: requests } });
  await renderWithQuery(<ListingDetailScreen id={id} />);
}

describe('İlan detayı (işveren)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows the route, cargo, fees and the empty request list', async () => {
    await open('listing-1', [sampleListing()]);

    expect(await screen.findByText('Bursa → Ankara')).toBeTruthy();
    expect(screen.getByText('Yayında')).toBeTruthy();
    expect(screen.getByText('Yayınlandı 27 Eki 13:00 · ≈ 383 km')).toBeTruthy();
    expect(screen.getByText('Uygun şoförler ilanını görüyor')).toBeTruthy();
    expect(screen.getByText('Yükleme Per 29 Eki 08:00’de başlıyor.')).toBeTruthy();
    expect(screen.getByText('Yükleme · Bursa · Nilüfer')).toBeTruthy();
    expect(screen.getByLabelText('Bursa → Ankara, ₺18.500')).toBeTruthy();
    expect(screen.getByText('Teslim: Cum 30 Eki 08:00–17:00')).toBeTruthy();
    expect(screen.getByText('≈ 383 km · yaklaşık 6 saat yol')).toBeTruthy();
    expect(screen.getByText('Gıda (kuru)')).toBeTruthy();
    expect(screen.getAllByText('33 palet')).toHaveLength(2);
    expect(screen.getByText('Platform payı (%3)')).toBeTruthy();
    expect(screen.getByText('₺17.945')).toBeTruthy();
    expect(await screen.findByText('Henüz talep yok')).toBeTruthy();
  });

  it('explains an expired listing and hides the request list', async () => {
    await open('listing-1', [sampleListing({ status: 'expired', adrClass: 'flammableLiquids', palletCount: null })]);

    expect(await screen.findByText('Yükleme zamanı geçti')).toBeTruthy();
    expect(screen.getByText('Süresi doldu')).toBeTruthy();
    expect(screen.getByText('Sınıf 3 · Yanıcı sıvı')).toBeTruthy();
    expect(screen.queryByText('Henüz talep yok')).toBeNull();
  });

  it('says so when the listing is not among the shipper’s listings', async () => {
    await open('missing', [sampleListing()]);

    expect(await screen.findByText('Bu ilan bulunamadı.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'İlanlarıma dön' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });
  it('counts waiting drivers in the header and explains the match before accepting', async () => {
    await open('listing-1', [sampleListing()], [sampleListingRequest()]);

    expect(await screen.findByText(/şoför bu yükü istiyor/)).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'Kabul et' }));

    expect(screen.getByText('Mehmet Demir ile anlaşılsın mı?')).toBeTruthy();
    expect(screen.getByText('Navlun emanete alınır.')).toBeTruthy();
    expect(screen.getByText('Telefon numaralarınız birbirinize açılır.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(screen.queryByText('Mehmet Demir ile anlaşılsın mı?')).toBeNull();
  });
});
