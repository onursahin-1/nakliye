import { clock, dayLabel, inTurkey } from '@/features/listings/format';

import type { MessageView } from './api';

/** Yazma çubuğunun üstündeki hazır cümleler; dokununca yalnızca metin kutusunu doldurur. */
export const QUICK_REPLIES = ['Yola çıktım', 'Rampadayım', 'Yükleme bitti', 'Teslim ettim'];

export type MessageDay = { key: string; label: string; messages: MessageView[] };

const dayKey = (iso: string) => inTurkey(new Date(iso)).toISOString().slice(0, 10);

function dayTitle(iso: string, now: Date): string {
  const key = dayKey(iso);
  if (key === dayKey(now.toISOString())) return 'BUGÜN';
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return 'DÜN';
  const { day, month } = dayLabel(new Date(iso));
  return `${day} ${month.replace(/i/g, 'İ').toUpperCase()}`;
}

/** Mesajları gün gün böler ("BUGÜN" çizgisi). */
export function groupMessages(messages: MessageView[], now = new Date()): MessageDay[] {
  const days: MessageDay[] = [];
  for (const message of messages) {
    const key = dayKey(message.sentAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.messages.push(message);
    else days.push({ key, label: dayTitle(message.sentAt, now), messages: [message] });
  }
  return days;
}

export const timeOfMessage = (message: MessageView) => clock(new Date(message.sentAt));
