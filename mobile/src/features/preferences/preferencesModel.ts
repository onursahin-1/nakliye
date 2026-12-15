import type { AdrClass, CargoType, PreferencesInput, PreferencesView, Region, TrailerType } from './api';
import { ADR, CARGO, DISTANCE_STEP, MAX_DISTANCE, REGIONS, distanceText, trailerLabel } from './texts';

/** Ekrandaki form: sunucudan gelen tercihlerin düzenlenen hâli. */
export type PreferencesForm = {
  plate: string;
  capacity: string;
  trailer: TrailerType | null;
  cargo: CargoType[];
  adr: AdrClass[];
  regions: Region[];
  maxDistanceKm: number;
  /** Dorse değişince çıkarılan yüklerin notu. */
  dropNote: string | null;
};

const MAX_CAPACITY = 40;
const TURKISH_PLATE = /^(0[1-9]|[1-7][0-9]|8[01])[A-Z]{1,3}\d{2,4}$/;

export function normalizePlate(plate: string): string {
  return plate.replace(/\s/g, '').toUpperCase();
}

export function fromView(view: PreferencesView): PreferencesForm {
  return {
    plate: view.vehicle?.plate ?? '',
    capacity: view.vehicle ? String(view.vehicle.capacityTons).replace('.', ',') : '',
    trailer: view.vehicle?.trailerType ?? null,
    cargo: view.vehicle ? view.cargoTypes : [],
    adr: view.adrClasses,
    regions: view.regions,
    maxDistanceKm: view.maxDistanceKm,
    dropNote: null,
  };
}

export function allowedCargo(view: PreferencesView, trailer: TrailerType | null): CargoType[] {
  if (!trailer) return [];
  return view.compatibility.find((c) => c.trailerType === trailer)?.cargoTypes ?? [];
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export const formActions = {
  setPlate: (form: PreferencesForm, plate: string): PreferencesForm => ({ ...form, plate }),
  setCapacity: (form: PreferencesForm, capacity: string): PreferencesForm => ({ ...form, capacity: capacity.replace(/[^\d,]/g, '') }),
  /** UC-01 5a: yeni dorseyle taşınamayan yükler çıkarılır ve kullanıcıya söylenir. */
  pickTrailer: (form: PreferencesForm, trailer: TrailerType, allowed: CargoType[]): PreferencesForm => {
    const dropped = form.cargo.filter((c) => !allowed.includes(c));
    const names = CARGO.filter((c) => dropped.includes(c.type)).map((c) => c.label);
    return {
      ...form,
      trailer,
      cargo: form.cargo.filter((c) => allowed.includes(c)),
      dropNote: names.length > 0 ? `${trailerLabel(trailer)} ile taşınamayacağı için çıkarıldı: ${names.join(', ')}.` : null,
    };
  },
  toggleCargo: (form: PreferencesForm, cargo: CargoType): PreferencesForm => ({ ...form, cargo: toggle(form.cargo, cargo), dropNote: null }),
  toggleAdr: (form: PreferencesForm, adr: AdrClass): PreferencesForm => ({ ...form, adr: toggle(form.adr, adr) }),
  toggleRegion: (form: PreferencesForm, region: Region): PreferencesForm => ({ ...form, regions: toggle(form.regions, region) }),
  setDistance: (form: PreferencesForm, km: number): PreferencesForm => ({
    ...form,
    maxDistanceKm: Math.min(MAX_DISTANCE, Math.max(DISTANCE_STEP, Math.round(km / DISTANCE_STEP) * DISTANCE_STEP)),
  }),
};

export function parseCapacity(text: string): number | null {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= MAX_CAPACITY ? value : null;
}

export function vehicleBlockers(form: PreferencesForm, capacity: number | null): string[] {
  const reasons: string[] = [];
  if (!TURKISH_PLATE.test(normalizePlate(form.plate))) reasons.push('Plakayı 16 MK 482 biçiminde yaz.');
  if (capacity === null) reasons.push(`Kapasiteyi ton olarak yaz (en fazla ${MAX_CAPACITY}).`);
  if (!form.trailer) reasons.push('Dorse tipini seç.');
  return reasons;
}

export type FormState = { blockers: string[]; input: PreferencesInput | null };

/** Kaydetmeye engel olanlar ve gönderilecek gövde. ADR sınıfları yalnızca geçerli ADR belgesiyle gider. */
export function evaluateForm(form: PreferencesForm, view: PreferencesView): FormState {
  const capacity = parseCapacity(form.capacity);
  const blockers = vehicleBlockers(form, capacity);
  if (form.cargo.length === 0) blockers.push('En az bir yük türü seç.');
  if (form.regions.length === 0) blockers.push('En az bir çalışma bölgesi seç.');
  if (blockers.length > 0 || !form.trailer || capacity === null) return { blockers, input: null };

  return {
    blockers,
    input: {
      vehicle: { plate: normalizePlate(form.plate), trailerType: form.trailer, capacityTons: capacity },
      adrClasses: view.adrDocument.state === 'valid' ? form.adr : [],
      cargoTypes: form.cargo,
      regions: form.regions,
      maxDistanceKm: form.maxDistanceKm,
    },
  };
}

/** Bilet özetindeki bir satır: büyük değer ve altındaki açıklama. */
export type Summary = { value: string; hint: string; muted?: boolean };

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

/** "Paletli, gıda, kırılabilir"; fazlası "Marmara, Karadeniz +2". */
function listText(names: string[], max: number): string {
  if (names.length <= max) return capitalize(names.join(', '));
  return `${capitalize(names.slice(0, max).join(', '))} +${names.length - max}`;
}

/** "34 TST 102" ve "Tenteli dorse · 24 t". */
export function vehicleSummary(form: PreferencesForm): Summary {
  if (!form.trailer || !form.plate.trim()) return { value: 'Araç eklenmedi', hint: 'Plaka, dorse ve kapasite', muted: true };
  return { value: plateText(form.plate), hint: `${trailerLabel(form.trailer)} · ${form.capacity || '?'} t` };
}

/** "Paletli, gıda, kırılabilir" ve "3 / 7 tür · 3 tür dorseye uymaz". */
export function cargoSummary(form: PreferencesForm, view: PreferencesView): Summary {
  const names = CARGO.filter((c) => form.cargo.includes(c.type)).map((c) => c.short);
  const blocked = form.trailer ? CARGO.length - allowedCargo(view, form.trailer).length : 0;
  const hint = `${names.length} / ${CARGO.length} tür${blocked > 0 ? ` · ${blocked} tür dorseye uymaz` : ''}`;
  if (names.length === 0) return { value: 'Seçilmedi', hint, muted: true };
  return { value: listText(names, 3), hint };
}

/** ADR: belge yoksa "Kapalı", varsa seçili sınıflar. */
export function adrSummary(form: PreferencesForm, view: PreferencesView): Summary {
  if (view.adrDocument.state !== 'valid') {
    return { value: 'Kapalı', hint: view.adrDocument.state === 'pending' ? 'ADR belgen inceleniyor' : 'ADR belgesi gerekir', muted: true };
  }
  const numbers = ADR.filter((a) => form.adr.includes(a.type)).map((a) => a.number);
  if (numbers.length === 0) return { value: 'Sınıf seçilmedi', hint: 'ADR belgen onaylı', muted: true };
  return { value: `Sınıf ${numbers.join(', ')}`, hint: `${numbers.length} / ${ADR.length} sınıf · ADR belgen onaylı` };
}

export function distanceSummary(form: PreferencesForm): Summary {
  const text = distanceText(form.maxDistanceKm);
  return { value: form.maxDistanceKm >= MAX_DISTANCE ? 'Sınırsız' : `En fazla ${text}`, hint: 'Yükleme–teslim yol mesafesi' };
}

/** "Marmara, Karadeniz +2" ve "Yükleme ve teslim noktası". */
export function regionSummary(form: PreferencesForm): Summary {
  const names = REGIONS.filter((r) => form.regions.includes(r.type)).map((r) => r.label);
  if (names.length === 0) return { value: 'Seçilmedi', hint: 'Yükleme ve teslim noktası', muted: true };
  if (names.length === REGIONS.length) return { value: 'Tüm Türkiye', hint: 'Yükleme ve teslim noktası' };
  return { value: listText(names, 2), hint: 'Yükleme ve teslim noktası' };
}

/** "34TST102" → "34 TST 102": il kodu, harfler ve sayılar arasına boşluk. */
export function plateText(plate: string): string {
  const compact = normalizePlate(plate).toLocaleUpperCase('tr');
  const match = /^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/.exec(compact);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : plate;
}

/**
 * Önizleme için gövde: plaka sayıyı etkilemediğinden eksik plaka engel değildir; dorse, kapasite ve en az bir yük türü
 * gerekir. Bölge boşsa sayı 0 çıkar, gösterilir.
 */
export function previewInput(form: PreferencesForm, view: PreferencesView): PreferencesInput | null {
  const capacity = parseCapacity(form.capacity);
  if (!form.trailer || capacity === null || form.cargo.length === 0) return null;
  return {
    vehicle: { plate: normalizePlate(form.plate), trailerType: form.trailer, capacityTons: capacity },
    adrClasses: view.adrDocument.state === 'valid' ? form.adr : [],
    cargoTypes: form.cargo,
    regions: form.regions,
    maxDistanceKm: form.maxDistanceKm,
  };
}
