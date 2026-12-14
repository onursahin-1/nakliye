import { clock, dayLabel, inTurkey } from '@/features/listings/format';

import type { NotificationItem, NotificationKind } from './api';

/** Şoförün ya da işverenin bir şey yapmasını bekleyen türler: üstte eylem kartı olarak çıkar. */
const WAITING: ReadonlySet<NotificationKind> = new Set<NotificationKind>(['offerReceived', 'ratingDue']);

export const isWaiting = (item: NotificationItem) => !item.readAt && WAITING.has(item.kind);

export type DayGroup = { key: string; label: string; items: NotificationItem[] };

const dayKey = (date: Date) => inTurkey(date).toISOString().slice(0, 10);

/** Gün başlığı: "BUGÜN", "DÜN" ya da "21 KAS" (Türkiye saatiyle). */
function dayTitle(date: Date, now: Date): string {
  const key = dayKey(date);
  if (key === dayKey(now)) return 'BUGÜN';
  if (key === dayKey(new Date(now.getTime() - 86_400_000))) return 'DÜN';
  const { day, month } = dayLabel(date);
  return `${day} ${month.replace(/i/g, 'İ').toUpperCase()}`;
}

/** Yolculuk şeridi: bildirimler sunucudan geldiği sırayla, gün gün gruplanır. */
export function groupByDay(items: NotificationItem[], now = new Date()): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const item of items) {
    const date = new Date(item.createdAt);
    const key = dayKey(date);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label: dayTitle(date, now), items: [item] });
  }
  return groups;
}

export const timeOf = (item: NotificationItem) => clock(new Date(item.createdAt));
