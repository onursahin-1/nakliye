import type { MessageView } from '@/features/messaging/api';
import { byDay, dayTitle, quickReplies } from '@/features/messaging/chatModel';

const now = new Date('2026-11-12T12:00:00Z');

function message(id: string, sentAt: string): MessageView {
  return { id, mine: true, sender: 'driver', body: id, hasPhoto: false, sentAt, readAt: null };
}

describe('Mesajlaşma modeli', () => {
  it('names the day in Turkey time', () => {
    expect(dayTitle('2026-11-12T06:00:00Z', now)).toBe('BUGÜN');
    expect(dayTitle('2026-11-11T20:30:00Z', now)).toBe('DÜN');
    // 21:30 UTC, Türkiye'de ertesi gün 00:30.
    expect(dayTitle('2026-11-10T21:30:00Z', now)).toBe('DÜN');
    expect(dayTitle('2026-11-05T09:00:00Z', now)).toBe('5 KAS');
  });

  it('splits the thread into days and keeps the order', () => {
    const days = byDay([message('a', '2026-11-11T08:00:00Z'), message('b', '2026-11-11T09:00:00Z'), message('c', '2026-11-12T08:00:00Z')], now);
    expect(days.map((d) => `${d.title}:${d.messages.map((m) => m.id).join('')}`)).toEqual(['DÜN:ab', 'BUGÜN:c']);
  });

  it('offers quick replies that fit the role', () => {
    expect(quickReplies('driver')).toContain('Rampadayım');
    expect(quickReplies('shipper')).toContain('Evrak hazır');
  });
});
