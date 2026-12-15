import { apiRequest } from '@/api/client';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-01). */
export type TrailerType = 'curtainsider' | 'boxTrailer' | 'reefer' | 'tanker' | 'flatbed' | 'lowbed';

export type CargoType = 'generalPallet' | 'dryFood' | 'coldChain' | 'fragile' | 'highValue' | 'oversize' | 'liquidBulk';

export type AdrClass =
  | 'explosives'
  | 'gases'
  | 'flammableLiquids'
  | 'flammableSolids'
  | 'oxidizers'
  | 'toxic'
  | 'radioactive'
  | 'corrosives'
  | 'miscellaneous';

export type Region =
  | 'marmara'
  | 'aegean'
  | 'mediterranean'
  | 'centralAnatolia'
  | 'blackSea'
  | 'easternAnatolia'
  | 'southeasternAnatolia';

export type AdrDocumentState = 'none' | 'pending' | 'valid' | 'rejected' | 'expired';

export type Vehicle = { plate: string; trailerType: TrailerType; capacityTons: number };

export type PreferencesView = {
  vehicle: Vehicle | null;
  adrClasses: AdrClass[];
  cargoTypes: CargoType[];
  regions: Region[];
  maxDistanceKm: number;
  adrDocument: { state: AdrDocumentState; validUntil: string | null };
  /** Hangi dorse hangi yükleri taşıyabilir (sunucudaki tablo). */
  compatibility: { trailerType: TrailerType; cargoTypes: CargoType[] }[];
};

export type PreferencesInput = {
  vehicle: Vehicle;
  adrClasses: AdrClass[];
  cargoTypes: CargoType[];
  regions: Region[];
  maxDistanceKm: number;
};

/** Kaydetmeden önce bu tercihlere uyan yayındaki ilan sayısı. */
export type PreferencesPreview = { matchingListings: number };

export const preferencesApi = {
  get: () => withAccessToken((token) => apiRequest<PreferencesView>('/me/preferences', { token })),
  save: (input: PreferencesInput) =>
    withAccessToken((token) => apiRequest<PreferencesView>('/me/preferences', { method: 'PUT', body: input, token })),
  preview: (input: PreferencesInput) =>
    withAccessToken((token) => apiRequest<PreferencesPreview>('/me/preferences/preview', { method: 'POST', body: input, token })),
};
