import { apiRequest } from '@/api/client';
import type { AdrClass, CargoType, Region, TrailerType } from '@/features/preferences/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-03, GET /market/listings). */
export type FitRule = 'trailer' | 'capacity' | 'cargoType' | 'regions' | 'distance' | 'adr';

/** Açık adres yok; konum yaklaşık 1 km'ye yuvarlanmış gelir. */
export type MarketStop = {
  province: string;
  district: string;
  region: Region;
  latitude: number;
  longitude: number;
  from: string;
  to: string;
};

export type MarketListing = {
  id: string;
  pickup: MarketStop;
  delivery: MarketStop;
  cargoType: CargoType;
  weightTons: number;
  palletCount: number | null;
  requiredTrailer: TrailerType;
  adrClass: AdrClass | null;
  distanceKm: number;
  freight: number;
  platformFee: number;
  driverPayout: number;
  payoutPerKm: number;
  distanceToPickupKm: number;
  companyName: string;
  fits: boolean;
  unmet: FitRule[];
  createdAt: string;
  /** UC-06: işverenin ortalama genel puanı; hiç puanı yoksa null. */
  shipperRating: number | null;
  shipperRatingCount: number;
  /** UC-15: işverenin profiline bağlantı için. */
  shipperId: string;
};

export type MarketPage = { profileReady: boolean; items: MarketListing[]; hiddenCount: number };

export type DriverFitView = {
  trailer: TrailerType;
  capacityTons: number;
  cargoTypes: CargoType[];
  adrClasses: AdrClass[];
  adrDocumentValid: boolean;
  regions: Region[];
  maxDistanceKm: number;
};

export type FitCheck = { rule: FitRule; ok: boolean };

export type MarketDetail = {
  listing: MarketListing;
  minTransitHours: number;
  platformFeeRate: number;
  checks: FitCheck[];
  driver: DriverFitView | null;
  returnLoads: MarketListing[];
};

export type Coordinates = { latitude: number; longitude: number };

export const marketApi = {
  search: (params: Record<string, string>) =>
    withAccessToken((token) => apiRequest<MarketPage>(`/market/listings?${new URLSearchParams(params).toString()}`, { token })),
  /** UC-11: şoförün devam eden işinin teslim noktasından çıkan uygun ilanlar. */
  returnLoads: (jobId: string) => withAccessToken((token) => apiRequest<MarketListing[]>(`/jobs/${encodeURIComponent(jobId)}/return-loads`, { token })),
  detail: (id: string, origin: Coordinates | null) => {
    const query = origin ? `?${new URLSearchParams({ originLat: String(origin.latitude), originLng: String(origin.longitude) }).toString()}` : '';
    return withAccessToken((token) => apiRequest<MarketDetail>(`/market/listings/${encodeURIComponent(id)}${query}`, { token }));
  },
};
