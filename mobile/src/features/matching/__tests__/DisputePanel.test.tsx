import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { Dispute } from '@/features/matching/api';
import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { disputeResultText, moneyBannerText } from '@/features/matching/matchingModel';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const ME = '6f1c2c1e-0000-4000-8000-000000000001';
const initial = useAuthStore.getState();

function sampleDispute(overrides: Partial<Dispute> = {}): Dispute {
  return {
    reason: 'missingOrDamaged',
    description: 'İki palet hasarlı geldi.',
    openedBy: 'shipper',
    openedAt: '2026-11-12T10:00:00Z',
    responseDueAt: '2026-11-14T10:00:00Z',
    responded: false,
    status: 'open',
    decision: null,
    driverAmount: null,
    shipperRefund: null,
    decidedAt: null,
    ...overrides,
  };
}

const me = { id: ME, name: 'Mehmet Demir', contactName: null, phone: '+905321112233' };
const disputedForDriver = (dispute: Partial<Dispute> = {}) => sampleJob({ status: 'disputed', driver: me, dispute: sampleDispute(dispute) });
const disputedForShipper = () => sampleJob({ status: 'disputed', shipper: { ...me, name: 'Kuzey Lojistik Ltd. Şti.' }, dispute: sampleDispute() });

describe('UC-14 itiraz sonucu metinleri', () => {
  it('shows who gets how much after the decision', () => {
    expect(disputeResultText(sampleDispute())).toBeNull();
    expect(disputeResultText(sampleDispute({ status: 'resolved', decision: 'partialPayment', driverAmount: 10000, shipperRefund: 7945 }))).toBe(
      'Kısmi ödeme · şoföre ₺10.000, işverene iade ₺7.945',
    );
    expect(disputeResultText(sampleDispute({ status: 'resolved', decision: 'fullPaymentToDriver', driverAmount: 17945, shipperRefund: 0 }))).toBe(
      'Ödemenin tamamı şoföre · şoföre ₺17.945',
    );
    expect(disputeResultText(sampleDispute({ status: 'withdrawn' }))).toBe('İtiraz geri çekildi; ödeme şoföre aktarıldı.');
  });

  it('does not say the driver was paid when the freight was refunded', () => {
    const refunded = sampleDispute({ status: 'resolved', decision: 'refundToShipper', driverAmount: 0, shipperRefund: 18500 });

    expect(moneyBannerText('completed', refunded)).toBe('Navlun işverene iade · şoföre ₺0, işverene iade ₺18.500');
    expect(moneyBannerText('completed', null)).toBe('Ödeme şoföre aktarıldı.');
    expect(moneyBannerText('disputed', sampleDispute())).toBe('Ödeme yönetici kararına kadar emanette.');
  });
});

describe('UC-14 iş ekranında itiraz', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('driver answers the shipper dispute', async () => {
    let sent: FormData | null = null;
    mockApi({
      'GET /jobs/job-1': { status: 200, body: disputedForDriver() },
      'GET /users/shipper-1/ratings': { status: 404, body: {} },
      'POST /jobs/job-1/dispute/respond': (body) => {
        sent = body as FormData;
        return { status: 200, body: disputedForDriver({ responded: true }) };
      },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('İtiraz · Eksik ya da hasarlı')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yanıtı gönder' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Yanıtın'), '  Yükleme fotoğrafında paletler sağlam. ');
    await fireEvent.press(screen.getByRole('button', { name: 'Yanıtı gönder' }));

    expect(await screen.findByText('Yanıtın yöneticiye iletildi. İstersen ek açıklama gönderebilirsin.')).toBeTruthy();
    expect(sent).toBeInstanceOf(FormData);
    expect((sent as unknown as FormData).get('text')).toBe('Yükleme fotoğrafında paletler sağlam.');
  });

  it('shipper withdraws the dispute after confirming', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: disputedForShipper() },
      'GET /users/driver-1/ratings': { status: 404, body: {} },
      'POST /jobs/job-1/dispute/withdraw': { status: 200, body: sampleJob({ status: 'completed', dispute: sampleDispute({ status: 'withdrawn' }) }) },
      'GET /jobs/job-1/rating': { status: 200, body: { canRate: true, deadline: null, given: null, received: null } },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Anlaştık, itirazı geri çek' }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/dispute/withdraw'))).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Evet, geri çek' }));

    expect((await screen.findAllByText('İtiraz geri çekildi; ödeme şoföre aktarıldı.')).length).toBeGreaterThan(0);
  });

  it('shows the admin decision in the history', async () => {
    mockApi({
      'GET /jobs/job-1': {
        status: 200,
        body: sampleJob({
          status: 'completed',
          dispute: sampleDispute({ status: 'resolved', decision: 'partialPayment', driverAmount: 10000, shipperRefund: 7945 }),
          events: [{ id: 'e-9', status: 'completed', at: '2026-11-14T12:00:00Z', actor: 'admin', hasPhoto: false, note: 'Yönetici kararı: kısmi ödeme. Gerekçe: iki palet hasarlı.' }],
        }),
      },
      'GET /users/driver-1/ratings': { status: 404, body: {} },
      'GET /jobs/job-1/rating': { status: 200, body: { canRate: false, deadline: null, given: null, received: null } },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect((await screen.findAllByText('Kısmi ödeme · şoföre ₺10.000, işverene iade ₺7.945')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Yönetici$/)).toBeTruthy();
  });
});
