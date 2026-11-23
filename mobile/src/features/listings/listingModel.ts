import type { AdrClass, CargoType, TrailerType } from '@/features/preferences/api';
import { CARGO } from '@/features/preferences/texts';

import type { CreateListingInput, District, Pin, QuoteView, StopInput } from './api';
import { dateTime, inTurkey } from './format';

/**
 * "Yeni ilan" formunun durumu (UC-02). Saatler Türkiye saatiyle "HH:mm", gün bugünden itibaren gün sayısı.
 * Mesafe ve fiyat sunucudan gelir; burada yalnızca formun tutarlılığı denetlenir (sunucu da aynılarını denetler).
 */
export type StopDraft = {
  provinceCode: number | null;
  districtId: number | null;
  address: string;
  pin: Pin | null;
  day: number;
  from: string;
  to: string;
};

export type ListingDraft = {
  pickup: StopDraft;
  delivery: StopDraft;
  cargo: CargoType | null;
  weight: string;
  pallets: string;
  trailer: TrailerType | null;
  adr: boolean;
  adrClass: AdrClass | null;
  freight: string;
};

export const MAX_WEIGHT = 40;
export const MAX_PIN_KM = 40;
export const DAY_COUNT = 14;
const MIN_ADDRESS = 5;

/** Sunucudaki TrailerCompatibility ile aynı tablo (UC-01 5a). Sunucu da denetler. */
const ENCLOSED: CargoType[] = ['generalPallet', 'dryFood', 'fragile', 'highValue'];
export const COMPATIBILITY: Record<TrailerType, CargoType[]> = {
  curtainsider: ENCLOSED,
  boxTrailer: ENCLOSED,
  reefer: [...ENCLOSED, 'coldChain'],
  tanker: ['liquidBulk'],
  flatbed: ['generalPallet', 'oversize'],
  lowbed: ['oversize'],
};

export function trailersFor(cargo: CargoType | null): TrailerType[] {
  if (!cargo) return [];
  return (Object.keys(COMPATIBILITY) as TrailerType[]).filter((t) => COMPATIBILITY[t].includes(cargo));
}

export function emptyDraft(): ListingDraft {
  const stop = (day: number, from: string, to: string): StopDraft => ({
    provinceCode: null,
    districtId: null,
    address: '',
    pin: null,
    day,
    from,
    to,
  });
  return {
    pickup: stop(1, '08:00', '12:00'),
    delivery: stop(2, '08:00', '17:00'),
    cargo: null,
    weight: '',
    pallets: '',
    trailer: null,
    adr: false,
    adrClass: null,
    freight: '',
  };
}

/** Yük türü değişince dorse uyumsuz kaldıysa ilk uyumlu dorse seçilir. */
export function pickCargo(draft: ListingDraft, cargo: CargoType): ListingDraft {
  const allowed = trailersFor(cargo);
  const trailer = draft.trailer && allowed.includes(draft.trailer) ? draft.trailer : allowed[0];
  return { ...draft, cargo, trailer };
}

/** Türkiye saatiyle "bugün + gün" tarihinin o saatini ISO (+03:00) olarak yazar. */
export function toIso(now: Date, day: number, time: string): string {
  const today = inTurkey(now);
  const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + day));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}T${time}:00+03:00`;
}

/** Formdaki bir günün başlangıcı (gün seçici için). */
export function dayDate(now: Date, day: number): Date {
  return new Date(toIso(now, day, '12:00'));
}

/** Ondalık sayı: "18,5" veya "18.5". */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** TL tutarı: binlik nokta yazılabilir ("18.500"), kuruş virgülle ("18.500,50"). */
export function parseMoney(text: string): number | null {
  return parseNumber(text.replace(/\./g, ''));
}

/** Rakam, virgül ve nokta dışındaki karakterleri atar. */
export function cleanNumber(text: string): string {
  return text.replace(/[^\d,.]/g, '');
}

/** Navlun kutusu: yalnızca rakam, binlik noktalarla ("18500" → "18.500"); en fazla 7 hane. */
export function freightText(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7);
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Önerilen aralığın ortası, 10 TL'ye yuvarlanmış. */
export function suggestedFreight(price: { low: number; high: number }): number {
  return Math.round((price.low + price.high) / 20) * 10;
}

export function distanceKm(a: Pin, b: Pin): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function centerOf(district: District): Pin {
  return { latitude: district.latitude, longitude: district.longitude };
}

type Times = { pickupFrom: number; pickupTo: number; deliveryFrom: number; deliveryTo: number };

function times(draft: ListingDraft, now: Date): Times {
  const ms = (stop: StopDraft, time: string) => new Date(toIso(now, stop.day, time)).getTime();
  return {
    pickupFrom: ms(draft.pickup, draft.pickup.from),
    pickupTo: ms(draft.pickup, draft.pickup.to),
    deliveryFrom: ms(draft.delivery, draft.delivery.from),
    deliveryTo: ms(draft.delivery, draft.delivery.to),
  };
}

function placeProblems(stop: StopDraft, label: string): string[] {
  const problems: string[] = [];
  if (stop.districtId === null) problems.push(`${label} ilini ve ilçesini seç.`);
  if (stop.address.trim().length < MIN_ADDRESS) problems.push(`${label} için açık adresi yaz (sokak, numara, OSB).`);
  return problems;
}

/** Teslim mesafeye göre yetişebilir mi? (Sunucudaki kuralla aynı: 70 km/sa, tam saate yuvarlanır.) */
export function transitProblem(draft: ListingDraft, now: Date, quote: Pick<QuoteView, 'roadKm' | 'minTransitHours'> | null): string | null {
  if (!quote) return null;
  const t = times(draft, now);
  const earliest = t.pickupFrom + quote.minTransitHours * 3_600_000;
  if (t.deliveryTo >= earliest) return null;
  return (
    `${Math.round(quote.roadKm)} km yol yaklaşık ${quote.minTransitHours} saat sürer: teslim en erken ` +
    `${dateTime(new Date(earliest).toISOString())} olabilir. Teslim aralığını uzat ya da başka güne al.`
  );
}

/** Adım 1 (güzergah) ilerlemeye engel olanlar. */
export function placesProblems(draft: ListingDraft): string[] {
  return [...placeProblems(draft.pickup, 'Yükleme yeri'), ...placeProblems(draft.delivery, 'Teslim yeri')];
}

/** Adım 2 (zaman) ilerlemeye engel olanlar. */
export function scheduleProblems(draft: ListingDraft, now: Date, quote: Pick<QuoteView, 'roadKm' | 'minTransitHours'> | null): string[] {
  const problems: string[] = [];
  const t = times(draft, now);
  if (t.pickupFrom >= t.pickupTo) problems.push('Yükleme saat aralığı geçersiz.');
  else if (t.pickupTo <= now.getTime()) problems.push('Yükleme zamanı geçmişte kalıyor.');
  if (t.deliveryFrom >= t.deliveryTo) problems.push('Teslim saat aralığı geçersiz.');
  else if (t.deliveryTo <= t.pickupFrom) problems.push('Teslim, yüklemeden önce bitemez.');
  const transit = transitProblem(draft, now, quote);
  if (transit && problems.length === 0) problems.push(transit);
  return problems;
}

export function weightProblem(weight: string): string | null {
  const value = parseNumber(weight);
  if (weight.trim() === '') return null;
  if (value === null || value <= 0) return 'Ağırlığı ton olarak yaz.';
  return value > MAX_WEIGHT ? `Ağırlık en fazla ${MAX_WEIGHT} ton olabilir. Yükü iki ilana bölebilirsin.` : null;
}

/** Adım 2 (yük) ilerlemeye engel olanlar. */
function palletProblem(text: string): string | null {
  if (text.trim() === '') return null;
  const pallets = parseNumber(text);
  return pallets === null || pallets <= 0 || !Number.isInteger(pallets) ? 'Palet sayısı pozitif bir tam sayı olmalı.' : null;
}

function trailerProblem(draft: ListingDraft): string | null {
  if (!draft.cargo) return null;
  return draft.trailer && COMPATIBILITY[draft.trailer].includes(draft.cargo) ? null : 'Dorse tipini seç.';
}

export function cargoProblems(draft: ListingDraft): string[] {
  const problems = [
    draft.cargo ? null : 'Yük türünü seç.',
    draft.weight.trim() === '' ? 'Ağırlığı yaz.' : weightProblem(draft.weight),
    palletProblem(draft.pallets),
    trailerProblem(draft),
    draft.adr && !draft.adrClass ? 'ADR sınıfını seç.' : null,
  ];
  return problems.filter((p): p is string => p !== null);
}

export function freightProblems(draft: ListingDraft): string[] {
  const value = parseMoney(draft.freight);
  return value === null || value <= 0 ? ['Navlun teklifini TL olarak yaz.'] : [];
}

/** Platform payı (iş eşleşince alınır; sunucudaki yuvarlamayla aynı). */
export function split(freight: number, rate: number) {
  const fee = Math.round(freight * rate * 100) / 100;
  return { fee, payout: Math.round((freight - fee) * 100) / 100 };
}

export type PriceVerdict = 'below' | 'inRange' | 'above';

export function verdict(freight: number, price: { low: number; high: number }): PriceVerdict {
  if (freight < price.low) return 'below';
  return freight > price.high ? 'above' : 'inRange';
}

function stopInput(stop: StopDraft, now: Date): StopInput {
  return {
    districtId: stop.districtId!,
    address: stop.address.trim(),
    pin: stop.pin,
    from: toIso(now, stop.day, stop.from),
    to: toIso(now, stop.day, stop.to),
  };
}

/** Yayınlama isteği; ancak tüm adımlar tamamsa çağrılır. */
export function buildInput(draft: ListingDraft, now: Date): CreateListingInput {
  return {
    pickup: stopInput(draft.pickup, now),
    delivery: stopInput(draft.delivery, now),
    cargo: {
      cargoType: draft.cargo!,
      weightTons: parseNumber(draft.weight)!,
      palletCount: parseNumber(draft.pallets),
      requiredTrailer: draft.trailer!,
      adrClass: draft.adr ? draft.adrClass : null,
    },
    freight: parseMoney(draft.freight)!,
  };
}

export function cargoLabel(cargo: CargoType): string {
  return CARGO.find((c) => c.type === cargo)?.label ?? cargo;
}
