import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { MessageView } from '@/features/messaging/api';
import { ChatScreen, PAYMENT_WARNING } from '@/features/messaging/ChatScreen';
import { JobDetailScreen } from '@/features/matching/JobDetailScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

function message(overrides: Partial<MessageView> = {}): MessageView {
  return {
    id: 'm-1',
    mine: true,
    sender: 'driver',
    body: "Yarın 08:00'de rampadayım.",
    hasPhoto: false,
    sentAt: '2026-11-10T09:00:00Z',
    readAt: '2026-11-10T09:05:00Z',
    ...overrides,
  };
}

describe('UC-13 mesajlaşma', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows the thread with a read receipt under my last message', async () => {
    mockApi({
      'GET /jobs/job-1/messages': {
        status: 200,
        body: { jobId: 'job-1', readOnly: false, messages: [message({ id: 'm-0', mine: false, sender: 'shipper', body: 'Rampa 3 boş.', hasPhoto: true }), message()] },
      },
    });
    await renderWithQuery(<ChatScreen jobId="job-1" />);

    expect(await screen.findByText('Rampa 3 boş.')).toBeTruthy();
    expect(screen.getByText('Fotoğrafı gör')).toBeTruthy();
    expect(screen.getByText('10 KAS')).toBeTruthy();
    expect(screen.getByText('12:00 · Okundu 12:05')).toBeTruthy();
  });

  it('sends a message and warns about payment details (3a)', async () => {
    let sent: FormData | null = null;
    mockApi({
      'GET /jobs/job-1/messages': { status: 200, body: { jobId: 'job-1', readOnly: false, messages: [] } },
      'POST /jobs/job-1/messages': (body) => {
        sent = body as FormData;
        return { status: 200, body: { message: message({ readAt: null }), paymentWarning: true } };
      },
    });
    await renderWithQuery(<ChatScreen jobId="job-1" />);

    expect(await screen.findByText(/Henüz mesaj yok/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gönder' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Mesajın'), '  IBAN TR33 0006 1005 1978 6457 8413 26 ');

    // Emanet şeridi hep görünür; ödeme bilgisi yazılınca uyarıya döner.
    expect(screen.getByText(PAYMENT_WARNING)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((sent as unknown as FormData).get('text')).toBe('IBAN TR33 0006 1005 1978 6457 8413 26');
    expect(screen.getByLabelText('Mesajın').props.value).toBe('');
  });

  it('fills the text box from a quick reply without sending', async () => {
    const fetchMock = mockApi({ 'GET /jobs/job-1/messages': { status: 200, body: { jobId: 'job-1', readOnly: false, messages: [] } } });
    await renderWithQuery(<ChatScreen jobId="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Hazır yanıt: Rampadayım' }));

    expect(screen.getByLabelText('Mesajın').props.value).toBe('Rampadayım');
    expect(fetchMock.mock.calls.some(([, init]) => (init as { method?: string } | undefined)?.method === 'POST')).toBe(false);
  });

  it('shows the other party and the job ticket in the header', async () => {
    mockApi({
      'GET /jobs/job-1/messages': { status: 200, body: { jobId: 'job-1', readOnly: false, messages: [] } },
      'GET /jobs/job-1': { status: 200, body: sampleJob() },
    });
    await renderWithQuery(<ChatScreen jobId="job-1" />);

    // Oturumdaki kullanıcı işin şoförü değil: karşı taraf şoför.
    expect(await screen.findByText('Mehmet Demir')).toBeTruthy();
    expect(screen.getByText('BUR')).toBeTruthy();
    expect(screen.getByText('ANK')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'İşi aç: Bursa → Ankara' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-1' } });
  });

  it('opens read-only when the conversation is closed (1a)', async () => {
    mockApi({ 'GET /jobs/job-1/messages': { status: 200, body: { jobId: 'job-1', readOnly: true, messages: [message()] } } });
    await renderWithQuery(<ChatScreen jobId="job-1" />);

    expect(await screen.findByText('Bu iş için yazışma kapandı; mesajlar yalnızca okunabilir.')).toBeTruthy();
    expect(screen.queryByLabelText('Mesajın')).toBeNull();
  });

  it('is reachable from the job screen', async () => {
    mockApi({ 'GET /jobs/job-1': { status: 200, body: sampleJob() }, 'GET /users/driver-1/ratings': { status: 404, body: {} } });
    await renderWithQuery(<JobDetailScreen id="job-1" />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Mesajlar' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/mesajlar/[id]', params: { id: 'job-1' } });
  });
});
