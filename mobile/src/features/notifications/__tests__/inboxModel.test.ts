import type { NotificationItem } from '@/features/notifications/api';
import { asksForRating, canReply, groupByJob, itemsOf, jobLine, jobStub, marketTeaser, tabOf, timeText, unreadOf } from '@/features/notifications/inboxModel';
import { sampleJob } from '@/test/matchingSamples';

function item(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'n-1',
    kind: 'matched',
    title: 'Talebin onaylandı',
    body: 'Bursa → Ankara işi senin.',
    jobId: 'job-1',
    listingId: null,
    createdAt: '2026-11-21T11:05:00Z',
    readAt: null,
    ...overrides,
  };
}

describe('Bildirim kutusu modeli', () => {
  it('sorts kinds into the three tabs and counts unread per tab', () => {
    expect(tabOf('listingMatch')).toBe('market');
    expect(tabOf('returnLoadMatch')).toBe('market');
    expect(tabOf('accountReviewed')).toBe('account');
    expect(tabOf('paymentReleased')).toBe('jobs');
    const items = [item(), item({ id: 'n-2', kind: 'listingMatch', jobId: null }), item({ id: 'n-3', kind: 'listingMatch', jobId: null, readAt: '2026-11-21T12:00:00Z' })];
    expect(itemsOf(items, 'market').map((i) => i.id)).toEqual(['n-2', 'n-3']);
    expect(unreadOf(items, 'market')).toBe(1);
    expect(unreadOf(items, 'account')).toBe(0);
  });

  it('groups notifications of the same job into one card and keeps the order', () => {
    const entries = groupByJob([item({ id: 'a' }), item({ id: 'b', jobId: null }), item({ id: 'c' }), item({ id: 'd', jobId: 'job-2' })]);
    expect(entries.map((e) => (e.type === 'job' ? `${e.jobId}:${e.items.map((i) => i.id).join('+')}` : e.item.id))).toEqual(['job-1:a+c', 'b', 'job-2:d']);
  });

  it('writes the time briefly: clock today, weekday this week, date before', () => {
    const now = new Date('2026-11-21T15:00:00Z');
    expect(timeText('2026-11-21T11:05:00Z', now)).toBe('14:05');
    expect(timeText('2026-11-20T11:05:00Z', now)).toBe('Dün 14:05');
    expect(timeText('2026-11-10T09:00:00Z', now)).toBe('10 Kas 12:00');
  });

  it('puts the next moment or the payout on the ticket stub', () => {
    const now = new Date('2026-11-10T12:00:00Z');
    expect(jobStub(sampleJob(), 'driver', now)).toEqual({ kicker: 'YÜKLEME', value: 'Yarın 08:00', tone: 'accent' });
    expect(jobStub(sampleJob({ status: 'completed' }), 'driver', now)).toEqual({ kicker: 'ÖDENDİ', value: expect.stringContaining('17.945'), tone: 'success' });
    expect(jobStub(sampleJob({ status: 'completed' }), 'shipper', now).kicker).toBe('TAMAMLANDI');
    expect(jobLine(sampleJob(), 'driver')).toBe('18 t · Kuzey Lojistik Ltd. Şti.');
    expect(jobLine(sampleJob(), 'shipper')).toBe('18 t · Mehmet Demir');
  });

  it('asks for a rating only on a completed job and offers a reply only while it runs', () => {
    const completed = sampleJob({ status: 'completed' });
    expect(asksForRating(completed, [item({ kind: 'paymentReleased' })])).toBe(true);
    expect(asksForRating(sampleJob(), [item({ kind: 'paymentReleased' })])).toBe(false);
    expect(canReply(sampleJob())).toBe(true);
    expect(canReply(completed)).toBe(false);
  });

  it('turns a market notification into a small listing teaser', () => {
    expect(marketTeaser(item({ kind: 'listingMatch', title: 'Sana uygun yeni yük: Samsun → İstanbul', body: 'Yarın 08:00, navlun 18.900 TL.' }))).toEqual({
      from: 'SAM',
      to: 'İST',
      price: '₺18.900',
    });
    expect(marketTeaser(item({ title: 'Hesabın onaylandı' }))).toBeNull();
  });
});
