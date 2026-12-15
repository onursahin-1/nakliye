import { inTurkey } from '@/features/listings/format';

import type { MessageView } from './api';

const MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];

function dayKey(iso: string): string {
  return inTurkey(new Date(iso)).toISOString().slice(0, 10);
}

/** Gün ayıracı: "BUGÜN", "DÜN", daha eskisi "12 KAS" (Türkiye saatiyle). */
export function dayTitle(iso: string, now: Date = new Date()): string {
  const key = dayKey(iso);
  if (key === dayKey(now.toISOString())) return 'BUGÜN';
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return 'DÜN';
  const t = inTurkey(new Date(iso));
  return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
}

/** Mesajlar günlere bölünür; sıra korunur. */
export function byDay(messages: MessageView[], now: Date = new Date()): { title: string; messages: MessageView[] }[] {
  const days: { key: string; title: string; messages: MessageView[] }[] = [];
  for (const message of messages) {
    const key = dayKey(message.sentAt);
    const last = days[days.length - 1];
    if (last && last.key === key) last.messages.push(message);
    else days.push({ key, title: dayTitle(message.sentAt, now), messages: [message] });
  }
  return days.map(({ title, messages: list }) => ({ title, messages: list }));
}

/** Tek dokunuşla yazılan hazır yanıtlar; gönderilmeden önce kutuda düzenlenebilir. */
export function quickReplies(role: 'driver' | 'shipper'): string[] {
  return role === 'driver'
    ? ['Yola çıktım', 'Rampadayım', 'Yükleme bitti', 'Evrak hazır mı?']
    : ['Rampa numarası?', 'Evrak hazır', 'Ne zaman yanaşırsın?', 'Teşekkürler'];
}
