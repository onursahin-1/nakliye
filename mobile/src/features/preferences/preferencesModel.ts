import type { AdrClass, CargoType, PreferencesInput, PreferencesView, Region, TrailerType } from './api';
import { CARGO, DISTANCE_STEP, MAX_DISTANCE, trailerLabel } from './texts';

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

function parseCapacity(text: string): number | null {
  const value = Number(text.replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= MAX_CAPACITY ? value : null;
}

function vehicleBlockers(form: PreferencesForm, capacity: number | null): string[] {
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

const sameSet = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Kayıtlı tercihlere göre kaç şeyin değiştiği (araç, yük türleri, ADR, bölgeler, mesafe): kaydet koçanında görünür. */
export function changeCount(form: PreferencesForm, saved: PreferencesForm): number {
  const vehicleChanged = normalizePlate(form.plate) !== normalizePlate(saved.plate) || form.capacity !== saved.capacity || form.trailer !== saved.trailer;
  return [
    vehicleChanged,
    !sameSet(form.cargo, saved.cargo),
    !sameSet(form.adr, saved.adr),
    !sameSet(form.regions, saved.regions),
    form.maxDistanceKm !== saved.maxDistanceKm,
  ].filter(Boolean).length;
}
