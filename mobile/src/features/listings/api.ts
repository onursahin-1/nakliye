import { apiRequest } from '@/api/client';
import type { AdrClass, CargoType, Region, TrailerType } from '@/features/preferences/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-02). */
export type District = {
  /** İl plaka kodu × 100 + ildeki sırası (ör. Bursa/Nilüfer). */
  id: number;
  name: string;
  provinceCode: number;
  provinceName: string;
  latitude: number;
  longitude: number;
  region: Region;
};

export type Province = { code: number; name: string; districts: District[] };

export type Pin = { latitude: number; longitude: number };

export type QuoteInput = {
  pickupDistrictId: number;
  pickupPin: Pin | null;
  deliveryDistrictId: number;
  deliveryPin: Pin | null;
  trailer: TrailerType | null;
  adr: boolean;
  freight: number | null;
};

export type QuoteView = {
  straightKm: number;
  roadKm: number;
  distanceMethod: string;
  minTransitHours: number;
  price: { low: number; high: number; ratePerKm: number } | null;
  platformFeeRate: number;
  split: { freight: number; platformFeeRate: number; platformFee: number; driverPayout: number } | null;
  belowSuggested: boolean;
};

export type StopInput = { districtId: number; address: string; pin: Pin | null; from: string; to: string };

export type CreateListingInput = {
  pickup: StopInput;
  delivery: StopInput;
  cargo: {
    cargoType: CargoType;
    weightTons: number;
    palletCount: number | null;
    requiredTrailer: TrailerType;
    adrClass: AdrClass | null;
  };
  freight: number;
};

export type ListingStatus = 'published' | 'matched' | 'cancelled' | 'expired';

export type StopView = {
  province: string;
  district: string;
  region: Region;
  address: string;
  latitude: number;
  longitude: number;
  from: string;
  to: string;
};

export type ListingView = {
  id: string;
  status: ListingStatus;
  pickup: StopView;
  delivery: StopView;
  cargoType: CargoType;
  weightTons: number;
  palletCount: number | null;
  requiredTrailer: TrailerType;
  adrClass: AdrClass | null;
  distanceKm: number;
  freight: number;
  platformFee: number;
  driverPayout: number;
  createdAt: string;
  /** UC-09: en son düzenlendiği an. */
  revisedAt: string | null;
  /** UC-09 2a: iptal gerekçesi. */
  cancelReason: string | null;
};

/** UC-09 adım 3: tarihler, yük ve navlun değişir; yerler değişmez. */
export type ReviseListingInput = {
  pickupFrom: string;
  pickupTo: string;
  deliveryFrom: string;
  deliveryTo: string;
  cargo: CreateListingInput['cargo'];
  freight: number;
};

export type PublishResult = { listing: ListingView; belowSuggested: boolean };

export const listingsApi = {
  /** Oturum gerekmez; liste uygulama sürümüyle değişir. */
  places: () => apiRequest<Province[]>('/places'),
  quote: (input: QuoteInput) =>
    withAccessToken((token) => apiRequest<QuoteView>('/listings/quote', { method: 'POST', body: input, token })),
  create: (input: CreateListingInput) =>
    withAccessToken((token) => apiRequest<PublishResult>('/listings', { method: 'POST', body: input, token })),
  mine: () => withAccessToken((token) => apiRequest<ListingView[]>('/me/listings', { token })),
  revise: (id: string, input: ReviseListingInput) =>
    withAccessToken((token) => apiRequest<PublishResult>(`/listings/${encodeURIComponent(id)}`, { method: 'PUT', body: input, token })),
  cancel: (id: string, reason: string) =>
    withAccessToken((token) => apiRequest<ListingView>(`/listings/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason }, token })),
};
