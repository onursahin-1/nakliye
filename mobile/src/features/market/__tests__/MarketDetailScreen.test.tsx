import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { MarketDetailScreen } from '@/features/market/MarketDetailScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleMarketDetail, sampleMarketListing, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

async function open(body: object, status = 200) {
  await useAuthStore.getState().setSession(sampleSession());
  const fetchMock = mockApi({ 'GET /market/listings/market-1': { status, body } });
  await renderWithQuery(<MarketDetailScreen id="market-1" origin={{ latitude: 40.22, longitude: 28.95 }} />);
  return fetchMock;
}

describe('Şoförün ilan detayı (UC-03)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows the payout, the fit and return loads; requests come with UC-04', async () => {
    const fetchMock = await open(sampleMarketDetail());

    expect(await screen.findByText('Bursa → Ankara')).toBeTruthy();
    expect(new URL(fetchMock.mock.calls[0][0] as string).searchParams.get('originLat')).toBe('40.22');
    expect(screen.getAllByText('₺17.945').length).toBeGreaterThan(0);
    expect(screen.getByText('Navlun ₺18.500 − platform payı %3 · ₺47 / km')).toBeTruthy();
    expect(screen.getByText('Konumuna 6,2 km · açık adres eşleşince görünür')).toBeTruthy();
    expect(screen.getByText('NEDEN SANA UYGUN')).toBeTruthy();
    expect(screen.getByText('Tenteli dorse, aracınla aynı')).toBeTruthy();
    expect(screen.getByText('383 km, en fazla 1.000 km içinde')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'İşi al' })).toBeDisabled();
    expect(screen.getByText('Talep gönderme bir sonraki sürümde açılacak (UC-04).')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Dönüş yükü: Ankara → Bursa' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/pazar/[id]', params: { id: 'market-2', originLat: '40.22', originLng: '28.95' } });
  });

  it('explains why a listing does not fit (4a)', async () => {
    await open(
      sampleMarketDetail({
        listing: sampleMarketListing({ requiredTrailer: 'reefer', cargoType: 'coldChain', fits: false, unmet: ['trailer', 'cargoType'] }),
        checks: [
          { rule: 'trailer', ok: false },
          { rule: 'cargoType', ok: false },
          { rule: 'capacity', ok: true },
        ],
        returnLoads: [],
      }),
    );

    expect(await screen.findByText('ARACINA UYMUYOR')).toBeTruthy();
    expect(screen.getByText('Frigorifik gerekli; senin aracın: Tenteli dorse')).toBeTruthy();
    expect(screen.getByText('Soğuk zincir tercihlerinde yok')).toBeTruthy();
    expect(screen.getByText('Bu ilan aracına ya da tercihlerine uymadığı için talep gönderemezsin.')).toBeTruthy();
    expect(screen.getByText('Teslimden sonraki 3 gün için şimdilik uygun dönüş yükü yok.')).toBeTruthy();
  });

  it('asks a driver without preferences to save them', async () => {
    await open(sampleMarketDetail({ driver: null, checks: [], listing: sampleMarketListing({ fits: false }) }));

    expect(await screen.findByText(/Aracını ve yük tercihlerini kaydedince/)).toBeTruthy();
  });

  it('says when the listing is no longer published', async () => {
    await open({ status: 404, code: 'not_found', detail: 'Bu ilan artık yayında değil.' }, 404);

    expect(await screen.findByText('Bu ilan artık yayında değil.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yük pazarına dön' }));
    expect(router.replace).toHaveBeenCalledWith('/pazar');
  });
});
