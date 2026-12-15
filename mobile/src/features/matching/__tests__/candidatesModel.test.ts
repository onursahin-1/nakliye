import type { Candidate } from '@/features/matching/api';
import { countdown, splitCandidates } from '@/features/matching/candidatesModel';

function candidate(driverId: string, overrides: Partial<Candidate> = {}): Candidate {
  return {
    driverId,
    name: driverId,
    trailer: 'curtainsider',
    capacityTons: 26,
    rating: null,
    ratingCount: 0,
    requestId: null,
    requestStatus: null,
    requestDirection: null,
    ...overrides,
  };
}

describe('Uygun şoförler modeli', () => {
  it('puts pending requests and offers on top and sorts the rest by score, unrated last', () => {
    const { news, free } = splitCandidates([
      candidate('new'),
      candidate('mid', { rating: 4.2, ratingCount: 3 }),
      candidate('asked', { requestId: 'r-1', requestStatus: 'pending', requestDirection: 'driverRequest' }),
      candidate('top', { rating: 4.8, ratingCount: 12 }),
      candidate('rejected', { rating: 4.9, ratingCount: 1, requestStatus: 'rejected' }),
    ]);
    expect(news.map((c) => c.driverId)).toEqual(['asked']);
    expect(free.map((c) => c.driverId)).toEqual(['rejected', 'top', 'mid', 'new']);
  });

  it('counts down the two-hour offer', () => {
    const now = new Date('2026-11-10T10:00:00Z');
    expect(countdown('2026-11-10T11:52:00Z', now)).toEqual({ text: '1:52', fraction: 112 / 120 });
    expect(countdown('2026-11-10T09:00:00Z', now)).toEqual({ text: '0:00', fraction: 0 });
  });
});
