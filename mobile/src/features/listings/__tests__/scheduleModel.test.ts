import type { Province } from '@/features/listings/api';
import { emptyDraft, type ListingDraft } from '@/features/listings/listingModel';
import { searchPlaces } from '@/features/listings/PlaceSheet';
import { dayTitle, lengthText, minuteIndex, timeline, transitLine, windowLine } from '@/features/listings/scheduleModel';
import { samplePlaces } from '@/test/fetchMock';

// 27 Ekim 2026 Salı 10:00 TSİ
const NOW = new Date('2026-10-27T07:00:00Z');
const QUOTE = { minTransitHours: 6 };

function draft(overrides: Partial<ListingDraft> = {}): ListingDraft {
  return { ...emptyDraft(), ...overrides };
}

describe('scheduleModel (UC-02 zaman adımı)', () => {
  it('names the days relative to today', () => {
    expect(dayTitle(NOW, 0)).toBe('Bugün · 27 Ekim Salı');
    expect(dayTitle(NOW, 1)).toBe('Yarın · 28 Ekim Çarşamba');
    expect(dayTitle(NOW, 2)).toBe('Perşembe · 29 Ekim');
    expect(windowLine(NOW, { day: 1, from: '08:00', to: '12:00' })).toBe('Yarın, 28 Eki · 08:00–12:00');
    expect(windowLine(NOW, { day: 5, from: '09:15', to: '17:45' })).toBe('Paz 1 Kas · 09:15–17:45');
  });

  it('describes window lengths in Turkish', () => {
    expect(lengthText(240)).toBe('4 saatlik');
    expect(lengthText(30)).toBe('30 dakikalık');
    expect(lengthText(270)).toBe('4 saat 30 dakikalık');
    expect(minuteIndex(45)).toBe(3);
    expect(minuteIndex(50)).toBe(3);
  });

  it('shows the earliest arrival after the pickup starts', () => {
    expect(transitLine(draft(), NOW, QUOTE)).toBe('Yol ≈ 6 saat · en erken varış Çar 28 Eki 14:00');
    expect(transitLine(draft(), NOW, null)).toBeNull();
  });

  it('places the windows on a two-day timeline', () => {
    const t = timeline(draft(), NOW, QUOTE);

    expect(t.labels).toEqual(['Çar 28 Eki', 'Per 29 Eki']);
    expect(t.pickup.left).toBeCloseTo(16.67, 1);
    expect(t.pickup.width).toBeCloseTo(8.33, 1);
    expect(t.earliest).toBeCloseTo(29.17, 1);
    expect(t.delivery.left).toBeCloseTo(66.67, 1);
    expect(t.delivery.width).toBeCloseTo(18.75, 1);
  });

  it('labels only the ends of a long timeline', () => {
    const base = emptyDraft();
    const t = timeline(draft({ delivery: { ...base.delivery, day: 7 } }), NOW, QUOTE);

    expect(t.labels).toHaveLength(7);
    expect(t.labels[0]).toBe('Çar 28 Eki');
    expect(t.labels[3]).toBe('');
    expect(t.labels[6]).toBe('Sal 3 Kas');
  });
});

describe('il/ilçe araması', () => {
  const places = samplePlaces() as Province[];

  it('finds a district by its own name and fills in the province', () => {
    expect(searchPlaces(places, 'nil').map((d) => `${d.name}, ${d.provinceName}`)).toEqual(['Nilüfer, Bursa']);
  });

  it('lists every district of a province typed by name, ignoring Turkish case', () => {
    expect(searchPlaces(places, 'ANKARA').map((d) => d.name)).toEqual(['Akyurt', 'Sincan']);
    expect(searchPlaces(places, 'istanbul').map((d) => d.name)).toEqual(['Adalar']);
  });

  it('also finds names that only contain the text', () => {
    expect(searchPlaces(places, 'lüf').map((d) => d.name)).toEqual(['Nilüfer']);
    expect(searchPlaces(places, '')).toEqual([]);
  });
});
