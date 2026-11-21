import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const ME = '6f1c2c1e-0000-4000-8000-000000000001';
const initial = useAuthStore.getState();

const completedForDriver = () =>
  sampleJob({ status: 'completed', driver: { id: ME, name: 'Mehmet Demir', contactName: null, phone: '+905321112233' } });

const open = { canRate: true, deadline: '2026-11-17T09:30:00Z', given: null, received: null };

const given = { id: 'r-1', overall: 5, timeliness: 4, communication: 5, reliability: 5, comment: 'Ödeme hızlıydı.', createdAt: '2026-11-10T10:00:00Z' };

const shipperProfile = {
  userId: 'shipper-1',
  displayName: 'Kuzey Lojistik Ltd. Şti.',
  role: 'shipper',
  average: 4.5,
  count: 12,
  timeliness: 4.2,
  communication: 4.8,
  reliability: 4.5,
  comments: [],
};

async function pickStars() {
  for (const label of ['Genel', 'Yük zamanında hazırdı', 'İletişim', 'Ödeme hızı']) {
    await fireEvent.press(screen.getByRole('button', { name: `${label}: 5 yıldız` }));
  }
}

describe('UC-06 karşılıklı puanlama', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('is not shown before the job is completed', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'delivered' }) },
      'GET /users/driver-1/ratings': { status: 200, body: { ...shipperProfile, userId: 'driver-1', role: 'driver' } },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('İŞİN GEÇMİŞİ')).toBeTruthy();
    expect(screen.queryByText('PUANLAMA')).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/jobs/job-1/rating'))).toBe(false);
  });

  it('driver rates the shipper with criteria for shippers and a comment', async () => {
    let sent: unknown = null;
    mockApi({
      'GET /jobs/job-1': { status: 200, body: completedForDriver() },
      'GET /jobs/job-1/rating': { status: 200, body: open },
      'GET /users/shipper-1/ratings': { status: 200, body: shipperProfile },
      'POST /jobs/job-1/rating': (body) => {
        sent = body;
        return { status: 200, body: { canRate: false, deadline: open.deadline, given, received: null } };
      },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('★ 4,5 (12 puan)')).toBeTruthy();
    await screen.findByRole('button', { name: 'Genel: 5 yıldız' });
    await pickStars();
    await fireEvent.press(screen.getByRole('button', { name: 'Ödeme hızı: 4 yıldız' }));
    await fireEvent.changeText(screen.getByLabelText('Yorum (isteğe bağlı)'), '  Ödeme hızlıydı. ');
    await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));

    expect(await screen.findByText('Verdiğin puan')).toBeTruthy();
    expect(screen.getByText('Karşı taraf henüz puan vermedi.')).toBeTruthy();
    expect(sent).toEqual({ overall: 5, timeliness: 5, communication: 5, reliability: 4, comment: 'Ödeme hızlıydı.' });
  });

  it('does not send until every criterion has stars', async () => {
    const fetchMock = mockApi({
      'GET /jobs/job-1': { status: 200, body: completedForDriver() },
      'GET /jobs/job-1/rating': { status: 200, body: open },
      'GET /users/shipper-1/ratings': { status: 200, body: shipperProfile },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Genel: 3 yıldız' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));

    expect(await screen.findByText('Her başlık için 1 ile 5 arasında yıldız seç.')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toBe(false);
  });

  it('shows the server message when the job was already rated (TC-09)', async () => {
    mockApi({
      'GET /jobs/job-1': { status: 200, body: completedForDriver() },
      'GET /jobs/job-1/rating': { status: 200, body: open },
      'GET /users/shipper-1/ratings': { status: 200, body: shipperProfile },
      'POST /jobs/job-1/rating': { status: 409, body: { detail: 'Bu işe zaten puan verdin.', status: 409 } },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await screen.findByRole('button', { name: 'Genel: 5 yıldız' });
    await pickStars();
    await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));

    expect(await screen.findByText('Bu işe zaten puan verdin.')).toBeTruthy();
  });

  it('shows both ratings once the shipper has rated too', async () => {
    mockApi({
      'GET /jobs/job-1': { status: 200, body: sampleJob({ status: 'completed' }) },
      'GET /jobs/job-1/rating': { status: 200, body: { canRate: false, deadline: open.deadline, given, received: { ...given, id: 'r-2', overall: 3, comment: null } } },
      'GET /users/driver-1/ratings': { status: 200, body: { ...shipperProfile, userId: 'driver-1', role: 'driver', average: null, count: 0 } },
    });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    expect(await screen.findByText('Verdiğin puan')).toBeTruthy();
    expect(screen.getByText('Aldığın puan')).toBeTruthy();
    expect(screen.getByText('Henüz puan yok')).toBeTruthy();
    expect(screen.getAllByLabelText('Genel: 3 yıldız')).toHaveLength(1);
    expect(screen.getByText('Zamanında teslim')).toBeTruthy();
  });
});
