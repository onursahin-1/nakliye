import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { Inbox, NotificationItem } from '@/features/notifications/api';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession, sampleUser } from '@/test/fetchMock';
import { sampleJob } from '@/test/matchingSamples';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

function item(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'n-1',
    kind: 'matched',
    title: 'Talebin onaylandı',
    body: 'Bursa → Ankara işi senin. İşverenin iletişim bilgileri iş ekranında.',
    jobId: 'job-1',
    listingId: null,
    createdAt: '2026-11-21T11:05:00Z',
    readAt: null,
    ...overrides,
  };
}

const inbox = (items: NotificationItem[]): Inbox => ({ unread: items.filter((i) => !i.readAt).length, items });

function posted(fetchMock: jest.Mock, path: string) {
  return fetchMock.mock.calls.some(([url, init]) => String(url).endsWith(path) && (init as RequestInit | undefined)?.method === 'POST');
}

describe('FR-16 bildirim kutusu', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('lists notifications with unread ones marked, in Turkey time', async () => {
    mockApi({
      'GET /notifications': {
        status: 200,
        body: inbox([item(), item({ id: 'n-2', kind: 'listingMatch', title: 'Sana uygun yeni yük: Bursa → Ankara', jobId: null, listingId: 'l-1', createdAt: '2026-11-21T07:00:00Z', readAt: '2026-11-21T10:00:00Z' })]),
      },
    });

    await renderWithQuery(<NotificationsScreen />);

    expect(await screen.findByLabelText('Okunmamış: Talebin onaylandı')).toBeTruthy();
    expect(screen.getByLabelText('Sana uygun yeni yük: Bursa → Ankara')).toBeTruthy();
    expect(screen.getByText('21 Kas 14:05')).toBeTruthy();
    expect(screen.getByText('Tümünü okundu yap (1)')).toBeTruthy();
  });

  it('marks a tapped notification read and opens its screen', async () => {
    const fetchMock = mockApi({
      'GET /notifications': [{ status: 200, body: inbox([item()]) }, { status: 200, body: inbox([item({ readAt: '2026-11-21T11:06:00Z' })]) }],
      'POST /notifications/n-1/read': { status: 204 },
    });
    await renderWithQuery(<NotificationsScreen />);

    fireEvent.press(await screen.findByLabelText('Okunmamış: Talebin onaylandı'));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-1' } });
    await waitFor(() => expect(posted(fetchMock, '/notifications/n-1/read')).toBe(true));
    expect(await screen.findByLabelText('Talebin onaylandı')).toBeTruthy();
  });

  it('groups a job’s news under its ticket and turns stars into a rating (design)', async () => {
    const fetchMock = mockApi({
      'GET /notifications': {
        status: 200,
        body: inbox([
          item({ id: 'n-3', kind: 'paymentReleased', title: 'Ödeme hesabına geçti', body: 'Bursa → Ankara işinin ödemesi yapıldı.' }),
          item({ id: 'n-4', kind: 'jobProgress', title: 'İş tamamlandı', readAt: '2026-11-21T10:00:00Z' }),
        ]),
      },
      'GET /me/jobs': { status: 200, body: [sampleJob({ status: 'completed' })] },
      'POST /notifications/n-3/read': { status: 204 },
    });
    await renderWithQuery(<NotificationsScreen />);

    expect(await screen.findByText('ÖDENDİ')).toBeTruthy();
    expect(screen.getByText('18 t · Kuzey Lojistik Ltd. Şti.')).toBeTruthy();
    expect(screen.getByText('İşvereni puanla')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yanıtla' })).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: '4 yıldız ver' }));

    expect(router.push).toHaveBeenCalledWith({ pathname: '/is/[id]', params: { id: 'job-1', puan: '4' } });
    await waitFor(() => expect(posted(fetchMock, '/notifications/n-3/read')).toBe(true));
  });

  it('marks everything read at once', async () => {
    const fetchMock = mockApi({
      'GET /notifications': [{ status: 200, body: inbox([item(), item({ id: 'n-2' })]) }, { status: 200, body: inbox([]) }],
      'POST /notifications/read-all': { status: 204 },
    });
    await renderWithQuery(<NotificationsScreen />);

    fireEvent.press(await screen.findByText('Tümünü okundu yap (2)'));

    await waitFor(() => expect(posted(fetchMock, '/notifications/read-all')).toBe(true));
    await waitFor(() => expect(screen.queryByText(/Tümünü okundu yap/)).toBeNull());
  });

  it('explains an empty inbox', async () => {
    mockApi({ 'GET /notifications': { status: 200, body: inbox([]) } });

    await renderWithQuery(<NotificationsScreen />);

    expect(await screen.findByText(/Henüz bildirimin yok/)).toBeTruthy();
  });

  it('shows the tab bar for a shipper, where the inbox is a tab', async () => {
    await useAuthStore.getState().setSession({ ...sampleSession(), user: { ...sampleUser, role: 'shipper', status: 'active' } });
    mockApi({ 'GET /notifications': { status: 200, body: inbox([]) } });

    await renderWithQuery(<NotificationsScreen />);

    expect(await screen.findByText(/Henüz bildirimin yok/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ana sayfa' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bildirimler', selected: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hesabım' })).toBeTruthy();
  });

  it('hides the tab bar for an approved driver, whose tabs have no inbox', async () => {
    await useAuthStore.getState().setSession({ ...sampleSession(), user: { ...sampleUser, status: 'active' } });
    mockApi({ 'GET /notifications': { status: 200, body: inbox([]) } });

    await renderWithQuery(<NotificationsScreen />);

    expect(await screen.findByText(/Henüz bildirimin yok/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ana sayfa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hesabım' })).toBeNull();
  });

  it('shows the unread count on the bell, capped at 99+', async () => {
    mockApi({ 'GET /notifications': { status: 200, body: { unread: 120, items: [] } } });
    const onOpen = jest.fn();

    await renderWithQuery(<NotificationBell onOpen={onOpen} />);

    expect(await screen.findByText('99+')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Bildirimler, 120 okunmamış'));
    expect(onOpen).toHaveBeenCalled();
  });

  it('shows a plain bell when nothing is unread', async () => {
    mockApi({ 'GET /notifications': { status: 200, body: inbox([]) } });

    await renderWithQuery(<NotificationBell onOpen={jest.fn()} />);

    expect(await screen.findByLabelText('Bildirimler')).toBeTruthy();
    expect(screen.queryByTestId('notification-badge')).toBeNull();
  });
});
