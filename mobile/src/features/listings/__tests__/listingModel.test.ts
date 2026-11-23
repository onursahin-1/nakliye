import type { District } from '@/features/listings/api';
import { dateTime, km, money, routeText, windowText } from '@/features/listings/format';
import { distanceNote } from '@/features/listings/RouteStep';
import {
  buildInput,
  cargoProblems,
  emptyDraft,
  freightProblems,
  parseMoney,
  parseNumber,
  pickCargo,
  placesProblems,
  scheduleProblems,
  freightText,
  split,
  suggestedFreight,
  toIso,
  trailersFor,
  verdict,
  type ListingDraft,
} from '@/features/listings/listingModel';
import { checkPin } from '@/features/listings/mapPickerModel';

// 27 Ekim 2026 10:00 TSİ
const NOW = new Date('2026-10-27T07:00:00Z');
const NILUFER: District = { id: 1612, name: 'Nilüfer', provinceCode: 16, provinceName: 'Bursa', latitude: 40.2156, longitude: 28.9408, region: 'marmara' };

function filled(overrides: Partial<ListingDraft> = {}): ListingDraft {
  const draft = emptyDraft();
  return {
    ...draft,
    pickup: { ...draft.pickup, provinceCode: 16, districtId: 1612, address: 'Nilüfer OSB 12' },
    delivery: { ...draft.delivery, provinceCode: 6, districtId: 622, address: 'Sincan OSB 5' },
    cargo: 'dryFood',
    weight: '18,5',
    pallets: '33',
    trailer: 'curtainsider',
    freight: '18.500',
    ...overrides,
  };
}

const QUOTE = { roadKm: 383, minTransitHours: 6 };

describe('listingModel (UC-02)', () => {
  it('writes form times in Turkey time', () => {
    expect(toIso(NOW, 0, '08:00')).toBe('2026-10-27T08:00:00+03:00');
    expect(toIso(NOW, 5, '17:30')).toBe('2026-11-01T17:30:00+03:00');
    // Gece 01:00 TSİ (önceki gün 22:00 UTC) hâlâ "bugün" Türkiye'de.
    expect(toIso(new Date('2026-10-26T22:00:00Z'), 0, '09:00')).toBe('2026-10-27T09:00:00+03:00');
  });

  it('asks for places and addresses first', () => {
    expect(placesProblems(emptyDraft())).toEqual([
      'Yükleme yeri ilini ve ilçesini seç.',
      'Yükleme yeri için açık adresi yaz (sokak, numara, OSB).',
      'Teslim yeri ilini ve ilçesini seç.',
      'Teslim yeri için açık adresi yaz (sokak, numara, OSB).',
    ]);
    expect(placesProblems(filled())).toEqual([]);
    expect(scheduleProblems(filled(), NOW, QUOTE)).toEqual([]);
  });

  it('rejects a delivery the truck cannot reach in time (3a)', () => {
    const draft = filled();
    const tooSoon = { ...draft, delivery: { ...draft.delivery, day: draft.pickup.day, from: '09:00', to: '11:00' } };

    expect(scheduleProblems(tooSoon, NOW, QUOTE)).toEqual([
      '383 km yol yaklaşık 6 saat sürer: teslim en erken 28 Eki 14:00 olabilir. Teslim aralığını uzat ya da başka güne al.',
    ]);
  });

  it('rejects reversed time windows', () => {
    const draft = filled();
    const reversed = { ...draft, pickup: { ...draft.pickup, from: '12:00', to: '08:00' } };

    expect(scheduleProblems(reversed, NOW, QUOTE)).toContain('Yükleme saat aralığı geçersiz.');
  });

  it('keeps only trailers that can carry the cargo', () => {
    expect(trailersFor('liquidBulk')).toEqual(['tanker']);
    expect(trailersFor('oversize')).toEqual(['flatbed', 'lowbed']);
    const switched = pickCargo(filled(), 'coldChain');
    expect(switched.trailer).toBe('reefer');
    expect(pickCargo(filled(), 'fragile').trailer).toBe('curtainsider');
  });

  it('lists cargo problems (4a)', () => {
    expect(cargoProblems(emptyDraft())).toEqual(['Yük türünü seç.', 'Ağırlığı yaz.']);
    expect(cargoProblems(filled({ weight: '45' }))).toEqual(['Ağırlık en fazla 40 ton olabilir. Yükü iki ilana bölebilirsin.']);
    expect(cargoProblems(filled({ pallets: '0', adr: true }))).toEqual(['Palet sayısı pozitif bir tam sayı olmalı.', 'ADR sınıfını seç.']);
    expect(cargoProblems(filled({ trailer: 'tanker' }))).toEqual(['Dorse tipini seç.']);
    expect(cargoProblems(filled())).toEqual([]);
  });

  it('parses Turkish numbers', () => {
    expect(parseNumber('18,5')).toBe(18.5);
    expect(parseMoney('18.500')).toBe(18500);
    expect(parseMoney('18.500,50')).toBe(18500.5);
    expect(freightProblems(filled({ freight: '' }))).toEqual(['Navlun teklifini TL olarak yaz.']);
    expect(freightText('18500')).toBe('18.500');
    expect(freightText('₺ 0012.345.678')).toBe('1.234.567');
    expect(suggestedFreight({ low: 14650, high: 19820 })).toBe(17240);
  });

  it('splits the freight like the server', () => {
    expect(split(18500, 0.03)).toEqual({ fee: 555, payout: 17945 });
    expect(verdict(12000, { low: 14650, high: 19820 })).toBe('below');
    expect(verdict(18500, { low: 14650, high: 19820 })).toBe('inRange');
    expect(verdict(25000, { low: 14650, high: 19820 })).toBe('above');
  });

  it('builds the publish request', () => {
    const input = buildInput(filled({ adr: false, adrClass: 'gases' }), NOW);

    expect(input.pickup).toEqual({ districtId: 1612, address: 'Nilüfer OSB 12', pin: null, from: '2026-10-28T08:00:00+03:00', to: '2026-10-28T12:00:00+03:00' });
    expect(input.cargo).toEqual({ cargoType: 'dryFood', weightTons: 18.5, palletCount: 33, requiredTrailer: 'curtainsider', adrClass: null });
    expect(input.freight).toBe(18500);
  });

  it('checks map pins against the district center', () => {
    expect(checkPin(NILUFER, { latitude: 40.2156, longitude: 28.9408 })).toMatchObject({ far: false, pinToSave: null, note: 'Şu an ilçe merkezinde' });
    const near = checkPin(NILUFER, { latitude: 40.244, longitude: 28.94 });
    expect(near.far).toBe(false);
    expect(near.note).toBe('İlçe merkezine 3,2 km');
    expect(near.pinToSave).toEqual({ latitude: 40.244, longitude: 28.94 });
    const far = checkPin(NILUFER, { latitude: 38.42, longitude: 27.14 });
    expect(far.far).toBe(true);
    expect(far.note).toMatch(/^Nokta Nilüfer merkezine \d+ km/);
  });

  it('formats money, distance and dates', () => {
    expect(money(18500)).toBe('₺18.500');
    expect(money(555.5)).toBe('₺555,50');
    expect(km(383.4)).toBe('383 km');
    expect(dateTime('2026-10-29T11:00:00Z')).toBe('29 Eki 14:00');
    expect(windowText('2026-10-29T05:00:00Z', '2026-10-29T09:00:00Z')).toBe('Per 29 Eki 08:00–12:00');
  });
});

describe('FR-06 mesafe metni', () => {
  const quote = { straightKm: 306.4, roadKm: 384.7, minTransitHours: 6, distanceMethod: 'road' };

  it('shows a measured road distance without the "approximately" mark', () => {
    expect(routeText(quote)).toBe('385 km karayolu · yaklaşık 6 saat yol');
    expect(distanceNote(quote as never)).toBe('Karayolu mesafesi (OSRM) · kuş uçuşu 306 km');
  });

  it('marks the straight-line estimate as approximate', () => {
    const estimate = { ...quote, roadKm: 383, distanceMethod: 'straightLine' };
    expect(routeText(estimate)).toBe('≈ 383 km · yaklaşık 6 saat yol');
    expect(distanceNote(estimate as never)).toBe('Kuş uçuşu 306 km × 1,25 · gerçek yol biraz farklı olabilir');
  });
});
