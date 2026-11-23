import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { ReturnLoadsScreen } from '@/features/market/ReturnLoadsScreen';
import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleMarketListing, sampleSession } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { routeParams, router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const ME = '6f1c2c1e-0000-4000-8000-000000000001';
const initial = useAuthStore.getState();
const me = { id: ME, name: 'Mehmet Demir', contactName: null, phone: '+905321112233' };

function setSearchParams(params: Record<string, string>) {
  for (const key of Object.keys(routeParams)) delete routeParams[key];
  Object.assign(routeParams, params);
}

describe('UC-11 dönüş yükleri ve UC-14 şoför itirazı', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    setSearchParams({});
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('driver opens return loads from an ongoing job, with the delivery point as origin', async () => {
    mockApi({ 'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'inTransit', driver: me }) }, 'GET /users/shipper-1/ratings': { status: 404, body: {} } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Dönüş yükleri' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/donus/[id]', params: { id: 'job-1', lat: '39.96', lng: '32.56', to: 'Ankara, Sincan' } });
  });

  it('lists return loads and opens one with distances from the delivery point', async () => {
    setSearchParams({ lat: '39.96', lng: '32.56', to: 'Ankara, Sincan' });
    mockApi({ 'GET /jobs/job-1/return-loads': { status: 200, body: [sampleMarketListing({ id: 'market-7' })] } });
    await renderWithQuery(<ReturnLoadsScreen jobId="job-1" />);

    expect(await screen.findByText('Ankara, Sincan çevresinden, teslimden sonra yüklenecek ve sana uyan ilanlar.')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('market-market-7'));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/pazar/[id]', params: { id: 'market-7', originLat: '39.96', originLng: '32.56' } });
  });

  it('suggests the market when there is no return load (2a)', async () => {
    setSearchParams({});
    mockApi({ 'GET /jobs/job-1/return-loads': { status: 200, body: [] } });
    await renderWithQuery(<ReturnLoadsScreen jobId="job-1" />);

    expect(await screen.findByText('Şu an uygun dönüş yükü yok')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yük pazarına git' }));
    expect(router.push).toHaveBeenCalledWith('/pazar');
  });

  it('driver can open a dispute after delivery (UC-14)', async () => {
    mockApi({
      'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'delivered', driver: me, autoConfirmAt: '2026-11-12T09:30:00Z' }) },
      'GET /users/shipper-1/ratings': { status: 404, body: {} },
      'POST /jobs/job-1/dispute': { status: 200, body: sampleJob({ status: 'disputed', driver: me }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Sorun var, itiraz et' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Ücret anlaşmazlığı' }));
    await fireEvent.changeText(screen.getByLabelText('Ne oldu?'), 'Bekleme ücreti ödenmiyor.');
    await fireEvent.press(screen.getByRole('button', { name: 'İtirazı gönder' }));

    expect(await screen.findByText('İtiraz incelemede; ödeme yönetici kararına kadar emanette.')).toBeTruthy();
  });
});
