import type { District, Province } from '@/features/listings/api';
import { decimal, km } from '@/features/listings/format';
import { cargoLabel, distanceKm, toIso } from '@/features/listings/listingModel';
import type { Region } from '@/features/preferences/api';
import { ADR, REGIONS, trailerLabel } from '@/features/preferences/texts';

import type { DriverFitView, FitCheck, MarketListing } from './api';

/**
 * Yük pazarı arama durumu (UC-03). Başlangıç telefonun konumundan ya da seçilen ilçenin merkezinden gelir;
 * varış isteğe bağlıdır. Tarihler Türkiye saatiyle gün sınırlarına göre hesaplanır.
 */
export type Place = { label: string; latitude: number; longitude: number; province: string; source: 'gps' | 'place' };

export type Radius = 25 | 50 | 100 | 200;
export type DestinationRadius = 25 | 50 | 100 | 'province';
export type DateRange = 'today' | 'tomorrow' | 'three' | 'week';
export type MarketSort = 'nearest' | 'payout' | 'perKm' | 'earliest' | 'shipperRating';

export type MarketSearch = {
  /** null: telefonun konumu kullanılır (alınabildiyse). */
  origin: Place | null;
  radiusKm: Radius;
  destination: Place | null;
  destinationRadius: DestinationRadius;
  range: DateRange;
  matchOnly: boolean;
  sort: MarketSort;
};

export const RADII: Radius[] = [25, 50, 100, 200];
export const DESTINATION_RADII: DestinationRadius[] = [25, 50, 100, 'province'];
export const RANGES: { value: DateRange; label: string; summary: string }[] = [
  { value: 'today', label: 'Bugün', summary: 'bugün' },
  { value: 'tomorrow', label: 'Yarın', summary: 'yarın' },
  { value: 'three', label: '3 gün', summary: 'önümüzdeki 3 gün' },
  { value: 'week', label: '7 gün', summary: 'önümüzdeki 7 gün' },
];
export const SORTS: { value: MarketSort; label: string }[] = [
  { value: 'nearest', label: 'En yakın' },
  { value: 'payout', label: 'En yüksek ücret' },
  { value: 'perKm', label: 'Km başı' },
  { value: 'earliest', label: 'En erken' },
  { value: 'shipperRating', label: 'İşveren puanı' },
];

export function defaultSearch(): MarketSearch {
  return { origin: null, radiusKm: 50, destination: null, destinationRadius: 50, range: 'week', matchOnly: true, sort: 'nearest' };
}

/** Başka ekrandan gelen yarıçap ve tarih aralığı (ör. ana ekranın "Tümünü gör"ü); geçersizse varsayılan kalır. */
export function searchFromParams(params: { radius?: string; range?: string }): MarketSearch {
  const base = defaultSearch();
  const radius = RADII.find((r) => String(r) === params.radius);
  const range = RANGES.find((r) => r.value === params.range)?.value;
  return { ...base, radiusKm: radius ?? base.radiusKm, range: range ?? base.range };
}

export function placeOf(district: District, source: Place['source']): Place {
  return {
    label: `${district.provinceName} · ${district.name}`,
    latitude: district.latitude,
    longitude: district.longitude,
    province: district.provinceName,
    source,
  };
}

/** Konuma en yakın ilçe merkezi (adres sorgusu yapmadan "Bursa · Nilüfer" yazabilmek için). */
export function nearestDistrict(provinces: Province[], point: { latitude: number; longitude: number }): District | null {
  let best: District | null = null;
  let bestKm = Infinity;
  for (const province of provinces) {
    for (const district of province.districts) {
      const away = distanceKm(point, district);
      if (away < bestKm) {
        best = district;
        bestKm = away;
      }
    }
  }
  return best;
}

/** Yükleme aralığının arandığı zaman dilimi (Türkiye saatiyle gün sonu 23:59). */
export function rangeOf(range: DateRange, now: Date): { from: string; until: string } {
  const nowIso = now.toISOString();
  switch (range) {
    case 'today':
      return { from: nowIso, until: toIso(now, 0, '23:59') };
    case 'tomorrow':
      return { from: toIso(now, 1, '00:00'), until: toIso(now, 1, '23:59') };
    case 'three':
      return { from: nowIso, until: toIso(now, 2, '23:59') };
    default:
      return { from: nowIso, until: toIso(now, 6, '23:59') };
  }
}

function destinationParams(search: MarketSearch): Record<string, string> {
  const destination = search.destination;
  if (!destination) return {};
  if (search.destinationRadius === 'province') return { destProvince: destination.province };
  return {
    destLat: String(destination.latitude),
    destLng: String(destination.longitude),
    destRadiusKm: String(search.destinationRadius),
  };
}

/** Sunucuya giden sorgu; başlangıç yoksa arama yapılmaz. */
export function toParams(search: MarketSearch, now: Date): Record<string, string> | null {
  if (!search.origin) return null;
  const { from, until } = rangeOf(search.range, now);
  return {
    originLat: String(search.origin.latitude),
    originLng: String(search.origin.longitude),
    radiusKm: String(search.radiusKm),
    ...destinationParams(search),
    from,
    until,
    matchOnly: String(search.matchOnly),
    sort: search.sort,
  };
}

export function destinationRadiusLabel(radius: DestinationRadius): string {
  return radius === 'province' ? 'Tüm il' : `${radius} km`;
}

export function regionLabel(region: Region): string {
  return REGIONS.find((r) => r.type === region)?.label ?? region;
}

/** "Sana 6 km", 1 km'den yakınsa "Sana 1 km'den yakın" */
export function nearText(awayKm: number): string {
  return awayKm < 1 ? "Sana 1 km'den yakın" : `Sana ${decimal(awayKm)} km`;
}

/** Kartlardaki kısa biçim: "6,2 km yakında". */
export function closeText(awayKm: number): string {
  return awayKm < 1 ? "1 km'den yakın" : `${decimal(awayKm)} km yakında`;
}

function adrNumber(listing: MarketListing): number {
  return ADR.find((a) => a.type === listing.adrClass)?.number ?? 0;
}

function tons(value: number): string {
  return `${decimal(value)} t`;
}

function regionsText(listing: MarketListing): string {
  const from = regionLabel(listing.pickup.region);
  const to = regionLabel(listing.delivery.region);
  return from === to ? from : `${from} → ${to}`;
}

/** Liste kartında, ilanın neden uymadığını anlatan kısa cümle (4a). */
export function unmetText(listing: MarketListing): string {
  switch (listing.unmet[0]) {
    case 'trailer':
      return `${trailerLabel(listing.requiredTrailer)} gerekli`;
    case 'capacity':
      return `${tons(listing.weightTons)} yük, aracının kapasitesini aşıyor`;
    case 'cargoType':
      return `${cargoLabel(listing.cargoType)} tercihlerinde yok`;
    case 'regions':
      return `${regionsText(listing)}, çalıştığın bölgelerin dışında`;
    case 'distance':
      return `${km(listing.distanceKm)}, en fazla mesafeni aşıyor`;
    case 'adr':
      return `ADR sınıf ${adrNumber(listing)} için belge ya da tercih uymuyor`;
    default:
      return 'Önce aracını ve yük tercihlerini kaydet';
  }
}

type Lines = { ok: string; bad: string };

function regionLines(listing: MarketListing, driver: DriverFitView): Lines {
  const missing = [listing.pickup.region, listing.delivery.region].filter((r, i, all) => !driver.regions.includes(r) && all.indexOf(r) === i);
  return { ok: `${regionsText(listing)}, bölgelerinde`, bad: `${missing.map(regionLabel).join(', ')} çalıştığın bölgelerde değil` };
}

function adrLines(listing: MarketListing, driver: DriverFitView): Lines {
  const n = adrNumber(listing);
  const bad = driver.adrDocumentValid ? `ADR sınıf ${n} tercihlerinde yok` : `ADR sınıf ${n} için geçerli ADR belgesi gerekli`;
  return { ok: `ADR sınıf ${n}, belgen geçerli`, bad };
}

function linesFor(check: FitCheck, listing: MarketListing, driver: DriverFitView): Lines {
  const cargo = cargoLabel(listing.cargoType);
  switch (check.rule) {
    case 'trailer':
      return { ok: `${trailerLabel(listing.requiredTrailer)}, aracınla aynı`, bad: `${trailerLabel(listing.requiredTrailer)} gerekli; senin aracın: ${trailerLabel(driver.trailer)}` };
    case 'capacity':
      return { ok: `${tons(listing.weightTons)}, ${tons(driver.capacityTons)} kapasitenin içinde`, bad: `${tons(listing.weightTons)} yük, aracının ${tons(driver.capacityTons)} kapasitesini aşıyor` };
    case 'cargoType':
      return { ok: `${cargo} tercihlerinde`, bad: `${cargo} tercihlerinde yok` };
    case 'regions':
      return regionLines(listing, driver);
    case 'distance':
      return { ok: `${km(listing.distanceKm)}, en fazla ${km(driver.maxDistanceKm)} içinde`, bad: `${km(listing.distanceKm)}; en fazla mesafen ${km(driver.maxDistanceKm)}` };
    default:
      return adrLines(listing, driver);
  }
}

/** İlan detayındaki "Neden sana uygun" satırı. */
export function fitLine(check: FitCheck, listing: MarketListing, driver: DriverFitView): string {
  const lines = linesFor(check, listing, driver);
  return check.ok ? lines.ok : lines.bad;
}
