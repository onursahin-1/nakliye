import type { AdrClass, CargoType, Region, TrailerType } from './api';

export const TRAILERS: { type: TrailerType; label: string }[] = [
  { type: 'curtainsider', label: 'Tenteli dorse' },
  { type: 'boxTrailer', label: 'Kapalı kasa' },
  { type: 'reefer', label: 'Frigorifik' },
  { type: 'tanker', label: 'Tanker' },
  { type: 'flatbed', label: 'Açık kasa' },
  { type: 'lowbed', label: 'Lowbed' },
];

export const CARGO: { type: CargoType; label: string; hint: string; short: string }[] = [
  { type: 'generalPallet', label: 'Paletli genel yük', hint: 'Koli, palet, ambalajlı ürün', short: 'paletli' },
  { type: 'dryFood', label: 'Gıda (kuru)', hint: 'Isı kontrolü gerektirmeyen', short: 'gıda' },
  { type: 'fragile', label: 'Kırılabilir / hassas', hint: 'Cam, beyaz eşya, elektronik', short: 'kırılabilir' },
  { type: 'highValue', label: 'Yüksek değerli', hint: 'Ek sigorta teminatı ister', short: 'yüksek değerli' },
  { type: 'coldChain', label: 'Soğuk zincir', hint: 'Frigorifik dorse gerekir', short: 'soğuk zincir' },
  { type: 'oversize', label: 'Gabari dışı', hint: 'Açık kasa veya lowbed gerekir', short: 'gabari dışı' },
  { type: 'liquidBulk', label: 'Dökme sıvı', hint: 'Tanker gerekir', short: 'dökme sıvı' },
];

export const ADR: { type: AdrClass; number: number; label: string }[] = [
  { type: 'explosives', number: 1, label: 'Patlayıcı' },
  { type: 'gases', number: 2, label: 'Gazlar' },
  { type: 'flammableLiquids', number: 3, label: 'Yanıcı sıvı' },
  { type: 'flammableSolids', number: 4, label: 'Yanıcı katı' },
  { type: 'oxidizers', number: 5, label: 'Oksitleyici' },
  { type: 'toxic', number: 6, label: 'Zehirli' },
  { type: 'radioactive', number: 7, label: 'Radyoaktif' },
  { type: 'corrosives', number: 8, label: 'Aşındırıcı' },
  { type: 'miscellaneous', number: 9, label: 'Diğer' },
];

export const REGIONS: { type: Region; label: string }[] = [
  { type: 'marmara', label: 'Marmara' },
  { type: 'centralAnatolia', label: 'İç Anadolu' },
  { type: 'aegean', label: 'Ege' },
  { type: 'mediterranean', label: 'Akdeniz' },
  { type: 'blackSea', label: 'Karadeniz' },
  { type: 'easternAnatolia', label: 'Doğu Anadolu' },
  { type: 'southeasternAnatolia', label: 'Güneydoğu Anadolu' },
];

export const MAX_DISTANCE = 3000;
export const DISTANCE_STEP = 50;
export const DISTANCE_PRESETS = [100, 400, 1000, MAX_DISTANCE];

export function trailerLabel(type: TrailerType): string {
  return TRAILERS.find((t) => t.type === type)?.label ?? type;
}

export function distanceText(km: number): string {
  return km >= MAX_DISTANCE ? 'Sınırsız' : `${km.toLocaleString('tr-TR')} km`;
}
