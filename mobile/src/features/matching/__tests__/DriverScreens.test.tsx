import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { directionsUrl } from '@/features/matching/JobDetailScreen';
import { RequestFooter } from '@/features/matching/RequestFooter';
import { countdown, SentSheet } from '@/features/matching/SentSheet';
import { plateText } from '@/features/home/AccountScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';
import { sampleJob, sampleMyRequest } from '@/test/matchingSamples';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

const SUMMARY = {
  from: { code: 'BRS', place: 'Nilüfer' },
  to: { code: 'ANK', place: 'Sincan' },
  middle: '383 km',
  line: 'Genel paletli · 18 t · Tenteli dorse',
  note: '12 Kas 08:00 – 12:00',
};

describe('şoför ekranları (B3)', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('countdown shows hours:minutes left and the share of the answer window', () => {
    const request = sampleMyRequest({ createdAt: '2026-11-10T08:00:00Z', expiresAt: '2026-11-10T10:00:00Z' });
    expect(countdown(request, new Date('2026-11-10T08:02:00Z'))).toEqual({ text: '1:58', share: 118 / 120 });
    expect(countdown(request, new Date('2026-11-10T11:00:00Z'))).toEqual({ text: '0:00', share: 0 });
  });

  it('plate is spaced like a number plate', () => {
    expect(plateText('34TST102')).toBe('34 TST 102');
    expect(plateText('06 ab 1234')).toBe('06 AB 1234');
    expect(plateText('XYZ')).toBe('XYZ');
  });

  it('directions open the stop in maps', () => {
    const job = sampleJob();
    expect(directionsUrl(job.pickup)).toBe(`https://www.google.com/maps/dir/?api=1&destination=${job.pickup.latitude},${job.pickup.longitude}`);
  });

  it('the countdown keeps running while the sheet is open', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-10T08:02:00Z') });
    try {
      const request = sampleMyRequest({ createdAt: '2026-11-10T08:00:00Z', expiresAt: '2026-11-10T10:00:00Z' });
      await render(<SentSheet request={request} summary={SUMMARY} busy={false} onWithdraw={jest.fn()} onMine={jest.fn()} onClose={jest.fn()} />);
      expect(screen.getByText('1:58')).toBeTruthy();
      expect(screen.getByText('sana geçecek')).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(screen.getByText('1:57')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('after sending, the "Talebin iletildi" sheet opens and leads to my requests', async () => {
    mockApi({
      'GET /me/requests': [{ status: 200, body: [] }, { status: 200, body: [sampleMyRequest()] }],
      'POST /market/listings/market-1/requests': { status: 201, body: sampleMyRequest() },
    });
    await renderWithQuery(<RequestFooter listingId="market-1" fits payout={17945} summary={SUMMARY} />);

    expect(await screen.findByText('Sana geçecek')).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'İşi al' }));

    expect(await screen.findByText('Talebin iletildi')).toBeTruthy();
    expect(screen.getByText('İŞVEREN KABUL EDERSE')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Taleplerime git' }));
    expect(router.push).toHaveBeenCalledWith('/taleplerim');
  });
});
