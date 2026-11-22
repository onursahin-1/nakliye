import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { etaFrom } from '@/features/matching/DelayForm';
import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { receiptOf } from '@/features/matching/JobExtras';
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

function bodyOf(fetchMock: jest.Mock, path: string): unknown {
  const call = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith(path) && (init as RequestInit | undefined)?.method === 'POST');
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : undefined;
}

describe('UC-12 varış ve gecikme', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('driver reports arrival at the pickup point first', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: asDriver() },
      'POST /jobs/job-1/arrived': { status: 200, body: asDriver({ arrivedAtPickupAt: '2026-11-11T05:10:00Z' }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Yükleme noktasındayım' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/jobs/job-1/arrived'))).toBe(true));
    expect(await screen.findByText('Yükleme bitince yüklenmiş aracın fotoğrafını ekle.')).toBeTruthy();
  });

  it('driver reports a delay with an estimated arrival and a reason', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: asDriver({ status: 'inTransit' }) },
      'POST /jobs/job-1/delay': { status: 200, body: asDriver({ status: 'inTransit', estimatedArrivalAt: '2026-11-12T16:00:00Z', delayReason: 'Gümrük kuyruğu uzun.' }) },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Gecikme bildir' }));
    await fireEvent.press(screen.getByLabelText('Gecikme: 2 saat'));
    expect(screen.getByRole('button', { name: 'Gecikmeyi bildir' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Neden?'), 'Gümrük kuyruğu uzun.');
    await fireEvent.press(screen.getByRole('button', { name: 'Gecikmeyi bildir' }));

    await waitFor(() => expect(bodyOf(fetchMock, '/jobs/job-1/delay')).toBeDefined());
    const body = bodyOf(fetchMock, '/jobs/job-1/delay') as { estimatedArrival: string; reason: string };
    expect(body.reason).toBe('Gümrük kuyruğu uzun.');
    expect(new Date(body.estimatedArrival).getTime() - Date.now()).toBeGreaterThan(119 * 60_000);
    expect(await screen.findByText('Gecikme: tahmini varış 12 Kas 19:00')).toBeTruthy();
  });

  it('shipper sees the arrival and the delay', async () => {
    mockApi({
      'GET /jobs/job-1': {
        status: 200,
        body: sampleJob({ arrivedAtPickupAt: '2026-11-11T05:10:00Z', estimatedArrivalAt: '2026-11-12T16:00:00Z', delayReason: 'Gümrük kuyruğu uzun.' }),
      },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('Şoför yükleme noktasında · 11 Kas 08:10')).toBeTruthy();
    expect(screen.getByText('Gümrük kuyruğu uzun.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Gecikme bildir' })).toBeNull();
  });

  it('computes the estimated arrival from now', () => {
    expect(etaFrom(new Date('2026-11-12T10:00:00Z'), 90)).toBe('2026-11-12T11:30:00.000Z');
  });
});

describe('UC-05 makbuz', () => {
  it('is issued only for a completed job, with the platform fee', () => {
    expect(receiptOf(sampleJob({ status: 'delivered' }))).toBeNull();
    expect(receiptOf(sampleJob({ id: 'a1b2c3d4-e5f6-4000-8000-000000000001', status: 'completed' }))).toEqual({
      number: 'NK-A1B2C3D4E5',
      issuedAt: '2026-11-10T09:30:00Z',
      freight: 18500,
      platformFee: 555,
      toDriver: 17945,
      refunded: 0,
    });
  });

  it('uses the admin decision when a dispute ended the job', () => {
    const dispute = { reason: 'missingOrDamaged', description: 'x', openedBy: 'shipper', openedAt: '', responseDueAt: '', responded: true, status: 'resolved', decidedAt: '' } as const;
    const partial = receiptOf(sampleJob({ status: 'completed', dispute: { ...dispute, decision: 'partialPayment', driverAmount: 10000, shipperRefund: 7945 } }));
    const refund = receiptOf(sampleJob({ status: 'completed', dispute: { ...dispute, decision: 'refundToShipper', driverAmount: 0, shipperRefund: 18500 } }));

    expect(partial).toMatchObject({ toDriver: 10000, refunded: 7945, platformFee: 555 });
    expect(refund).toMatchObject({ toDriver: 0, refunded: 18500, platformFee: 0 });
  });
});
