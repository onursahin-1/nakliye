import type { QuoteView } from './api';
import { clock, dayLabel, longDayLabel } from './format';
import { dayDate, toIso, type ListingDraft, type StopDraft } from './listingModel';

/**
 * "Zaman" adımı (UC-02 v2): yükleme/teslim aralıkları, kaydırmalı saat seçici ve iki günlük zaman çizelgesi.
 * Saatler Türkiye saatiyle "HH:mm"; dakika 15'er artar.
 */
export const MINUTES = [0, 15, 30, 45];
export const HOURS = Array.from({ length: 24 }, (_, h) => h);

const pad = (n: number) => String(n).padStart(2, '0');

export function splitTime(time: string): { hour: number; minute: number } {
  const [hour, minute] = time.split(':').map(Number);
  return { hour, minute };
}

export function joinTime(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`;
}

export function minutesOf(time: string): number {
  const { hour, minute } = splitTime(time);
  return hour * 60 + minute;
}

/** Dakika çarkındaki sıra; 15'in katı olmayan eski değerler en yakın alt değere oturur. */
export function minuteIndex(minute: number): number {
  return Math.min(MINUTES.length - 1, Math.floor(minute / 15));
}

/** 240 → "4 saatlik", 30 → "30 dakikalık", 270 → "4 saat 30 dakikalık" */
export function lengthText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} saatlik`;
  if (h === 0) return `${m} dakikalık`;
  return `${h} saat ${m} dakikalık`;
}

/** Kısa gün adı: "Bugün", "Yarın", "Per" */
export function shortDayName(now: Date, day: number): string {
  if (day === 0) return 'Bugün';
  if (day === 1) return 'Yarın';
  return dayLabel(dayDate(now, day)).dow;
}

/** Kart başlığı: "Yarın · 28 Ekim Çarşamba" ya da "Perşembe · 29 Ekim" */
export function dayTitle(now: Date, day: number): string {
  const { dow, day: date, month } = longDayLabel(dayDate(now, day));
  if (day === 0) return `Bugün · ${date} ${month} ${dow}`;
  if (day === 1) return `Yarın · ${date} ${month} ${dow}`;
  return `${dow} · ${date} ${month}`;
}

/** Özet satırı: "Yarın, 28 Eki · 08:00–12:00" ya da "Per 29 Eki · 08:00–17:00" */
export function windowLine(now: Date, stop: Pick<StopDraft, 'day' | 'from' | 'to'>): string {
  const { dow, day, month } = dayLabel(dayDate(now, stop.day));
  const name = stop.day <= 1 ? `${shortDayName(now, stop.day)}, ${day} ${month}` : `${dow} ${day} ${month}`;
  return `${name} · ${stop.from}–${stop.to}`;
}

type Transit = Pick<QuoteView, 'minTransitHours'> | null;

/** Yükleme başlar başlamaz yola çıkılırsa en erken varış. */
export function earliestArrival(draft: ListingDraft, now: Date, quote: Transit): Date | null {
  if (!quote) return null;
  const start = new Date(toIso(now, draft.pickup.day, draft.pickup.from)).getTime();
  return new Date(start + quote.minTransitHours * 3_600_000);
}

/** "Yol ≈ 6 saat · en erken varış Çar 28 Eki 14:00" */
export function transitLine(draft: ListingDraft, now: Date, quote: Transit): string | null {
  const earliest = earliestArrival(draft, now, quote);
  if (!earliest || !quote) return null;
  const { dow, day, month } = dayLabel(earliest);
  return `Yol ≈ ${quote.minTransitHours} saat · en erken varış ${dow} ${day} ${month} ${clock(earliest)}`;
}

export type Bar = { left: number; width: number };

export type Timeline = { labels: string[]; pickup: Bar; delivery: Bar; earliest: number | null };

/**
 * Yükleme gününden teslim gününe (en az iki gün) uzanan çizelgede konumlar, yüzde olarak.
 * Dört günden uzunsa yalnızca ilk ve son günün adı yazılır.
 */
export function timeline(draft: ListingDraft, now: Date, quote: Transit): Timeline {
  const first = Math.min(draft.pickup.day, draft.delivery.day);
  const last = Math.max(draft.pickup.day, draft.delivery.day, first + 1);
  const days = last - first + 1;
  const at = (day: number, minutes: number) => Math.min(100, Math.max(0, (((day - first) * 1440 + minutes) / (days * 1440)) * 100));
  const bar = (stop: StopDraft): Bar => {
    const left = at(stop.day, minutesOf(stop.from));
    return { left, width: Math.max(0, at(stop.day, minutesOf(stop.to)) - left) };
  };
  const earliest = earliestArrival(draft, now, quote);
  const startMs = new Date(toIso(now, first, '00:00')).getTime();
  const name = (day: number) => {
    const { dow, day: date, month } = dayLabel(dayDate(now, day));
    return `${dow} ${date} ${month}`;
  };
  const labels = Array.from({ length: days }, (_, i) => (days <= 4 || i === 0 || i === days - 1 ? name(first + i) : ''));
  return {
    labels,
    pickup: bar(draft.pickup),
    delivery: bar(draft.delivery),
    earliest: earliest ? Math.min(100, ((earliest.getTime() - startMs) / (days * 86_400_000)) * 100) : null,
  };
}
