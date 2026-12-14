import type { AdrClass, CargoType, Region, TrailerType } from './api';

export const TRAILERS: { type: TrailerType; label: string }[] = [
  { type: 'curtainsider', label: 'Tenteli dorse' },
  { type: 'boxTrailer', label: 'Kapalı kasa' },
  { type: 'reefer', label: 'Frigorifik' },
  { type: 'tanker', label: 'Tanker' },
  { type: 'flatbed', label: 'Açık kasa' },
  { type: 'lowbed', label: 'Lowbed' },
];

/** `short`: kutunun üstündeki kısa ad; ekran okuyucu tam adı okur. */
export const CARGO: { type: CargoType; label: string; short: string; hint: string }[] = [
  { type: 'generalPallet', label: 'Paletli genel yük', short: 'Paletli genel', hint: 'Koli, palet, ambalajlı ürün' },
  { type: 'dryFood', label: 'Gıda (kuru)', short: 'Gıda (kuru)', hint: 'Isı kontrolü gerektirmeyen' },
  { type: 'fragile', label: 'Kırılabilir / hassas', short: 'Kırılabilir', hint: 'Cam, beyaz eşya, elektronik' },
  { type: 'highValue', label: 'Yüksek değerli', short: 'Yüksek değerli', hint: 'Ek sigorta teminatı ister' },
  { type: 'coldChain', label: 'Soğuk zincir', short: 'Soğuk zincir', hint: 'Frigorifik dorse gerekir' },
  { type: 'oversize', label: 'Gabari dışı', short: 'Gabari dışı', hint: 'Açık kasa veya lowbed gerekir' },
  { type: 'liquidBulk', label: 'Dökme sıvı', short: 'Dökme sıvı', hint: 'Tanker gerekir' },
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

export const REGIONS: { type: Region; label: string; short?: string }[] = [
  { type: 'marmara', label: 'Marmara' },
  { type: 'centralAnatolia', label: 'İç Anadolu' },
  { type: 'aegean', label: 'Ege' },
  { type: 'mediterranean', label: 'Akdeniz' },
  { type: 'blackSea', label: 'Karadeniz' },
  { type: 'easternAnatolia', label: 'Doğu Anadolu' },
  { type: 'southeasternAnatolia', label: 'Güneydoğu Anadolu', short: 'Güneydoğu' },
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
