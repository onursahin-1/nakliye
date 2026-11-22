import { File } from 'expo-file-system';

import { apiRequest } from '@/api/client';
import type { PickedFile } from '@/features/onboarding/api';
import type { AdrClass, CargoType, TrailerType } from '@/features/preferences/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-04). */
/** superseded: işveren ilanı değiştirdi, yeniden gönderilebilir (UC-09); listingCancelled: ilan iptal edildi. */
export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired' | 'superseded' | 'listingCancelled';

export type JobStatus = 'matched' | 'loaded' | 'inTransit' | 'delivered' | 'completed' | 'disputed' | 'cancelled';

export type RouteSummary = {
  pickupProvince: string;
  pickupDistrict: string;
  pickupFrom: string;
  pickupTo: string;
  deliveryProvince: string;
  deliveryDistrict: string;
  deliveryFrom: string;
  deliveryTo: string;
  distanceKm: number;
};

/** Şoförün "Taleplerim" listesindeki talep; kabul edildiyse jobId dolu gelir. */
export type MyRequest = {
  id: string;
  listingId: string;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  route: RouteSummary;
  cargoType: CargoType;
  weightTons: number;
  driverPayout: number;
  companyName: string;
  jobId: string | null;
  /** UC-10: işverenden gelen teklif mi, şoförün kendi talebi mi. */
  direction: RequestDirection;
};

export type RequestDirection = 'driverRequest' | 'shipperOffer';

/** UC-10 adım 2: ilana uyan, o tarihlerde boş şoför. Telefon gelmez. */
export type Candidate = {
  driverId: string;
  name: string;
  trailer: TrailerType;
  capacityTons: number;
  rating: number | null;
  ratingCount: number;
  requestId: string | null;
  requestStatus: RequestStatus | null;
  requestDirection: RequestDirection | null;
};

/** İşverenin gördüğü talep; şoförün telefonu eşleşmeden önce gelmez. */
export type ListingRequest = {
  id: string;
  driverId: string;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  driverName: string;
  trailer: TrailerType | null;
  capacityTons: number | null;
  direction: RequestDirection;
};

export type Party = { id: string; name: string; contactName: string | null; phone: string };

export type JobStop = { province: string; district: string; address: string; latitude: number; longitude: number; from: string; to: string };

export type Job = {
  id: string;
  listingId: string;
  status: JobStatus;
  statusChangedAt: string;
  pickup: JobStop;
  delivery: JobStop;
  cargoType: CargoType;
  weightTons: number;
  palletCount: number | null;
  requiredTrailer: TrailerType;
  adrClass: AdrClass | null;
  distanceKm: number;
  freight: number;
  platformFee: number;
  driverPayout: number;
  shipper: Party;
  driver: Party;
  vehicle: { plate: string; trailer: TrailerType; capacityTons: number } | null;
  events: JobEvent[];
  /** UC-12 adım 1: şoför yükleme noktasına vardığını bildirdi. */
  arrivedAtPickupAt?: string | null;
  /** UC-12 3a: şoförün bildirdiği son tahmini varış ve nedeni. */
  estimatedArrivalAt?: string | null;
  delayReason?: string | null;
  /** Teslim edildiyse işverenin onay süresinin bittiği an (UC-05 4b). */
  autoConfirmAt: string | null;
  /** UC-14: itiraz açıldıysa dolu gelir. */
  dispute: Dispute | null;
};

export type DisputeStatus = 'open' | 'resolved' | 'withdrawn';

export type DisputeDecision = 'fullPaymentToDriver' | 'partialPayment' | 'refundToShipper';

/** UC-14: tutarlar yalnızca yönetici karar verdiyse dolu gelir. */
export type Dispute = {
  reason: DisputeReason;
  description: string;
  openedBy: 'driver' | 'shipper';
  openedAt: string;
  responseDueAt: string;
  responded: boolean;
  status: DisputeStatus;
  decision: DisputeDecision | null;
  driverAmount: number | null;
  shipperRefund: number | null;
  decidedAt: string | null;
};

/** UC-12 durum geçmişindeki bir adım. */
export type JobEvent = { id: string; status: JobStatus; at: string; actor: 'driver' | 'shipper' | 'admin'; hasPhoto: boolean; note: string | null };

export type DisputeReason = 'missingOrDamaged' | 'delay' | 'paymentDisagreement' | 'other';

/** Yükleme ve teslim fotoğrafı; onboarding'deki gibi expo-file-system File nesnesiyle gönderilir. */
export function buildPhotoForm(photo: PickedFile): FormData {
  const form = new FormData();
  form.append('photo', new File(photo.uri) as unknown as Blob, photo.name);
  return form;
}

const id = (value: string) => encodeURIComponent(value);

/** UC-12 4a: çevrimdışı kaydedilen adımın cihazdaki zamanı (sorgu parametresi). */
const at = (occurredAt?: string) => (occurredAt ? `?occurredAt=${encodeURIComponent(occurredAt)}` : '');

export const matchingApi = {
  request: (listingId: string) =>
    withAccessToken((token) => apiRequest<MyRequest>(`/market/listings/${id(listingId)}/requests`, { method: 'POST', token })),
  myRequests: () => withAccessToken((token) => apiRequest<MyRequest[]>('/me/requests', { token })),
  withdraw: (requestId: string) =>
    withAccessToken((token) => apiRequest<void>(`/me/requests/${id(requestId)}/withdraw`, { method: 'POST', token })),
  listingRequests: (listingId: string) =>
    withAccessToken((token) => apiRequest<ListingRequest[]>(`/listings/${id(listingId)}/requests`, { token })),
  approve: (listingId: string, requestId: string) =>
    withAccessToken((token) => apiRequest<Job>(`/listings/${id(listingId)}/requests/${id(requestId)}/approve`, { method: 'POST', token })),
  reject: (listingId: string, requestId: string) =>
    withAccessToken((token) => apiRequest<void>(`/listings/${id(listingId)}/requests/${id(requestId)}/reject`, { method: 'POST', token })),
  myJobs: () => withAccessToken((token) => apiRequest<Job[]>('/me/jobs', { token })),
  candidates: (listingId: string) => withAccessToken((token) => apiRequest<Candidate[]>(`/listings/${id(listingId)}/candidates`, { token })),
  offer: (listingId: string, driverId: string) =>
    withAccessToken((token) => apiRequest<Candidate>(`/listings/${id(listingId)}/offers`, { method: 'POST', body: { driverId }, token })),
  acceptOffer: (requestId: string) => withAccessToken((token) => apiRequest<Job>(`/me/offers/${id(requestId)}/accept`, { method: 'POST', token })),
  declineOffer: (requestId: string) => withAccessToken((token) => apiRequest<void>(`/me/offers/${id(requestId)}/decline`, { method: 'POST', token })),
  job: (jobId: string) => withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}`, { token })),
};

/** UC-14 adım 4: karşı tarafın yanıtı; fotoğraf isteğe bağlı. */
export function buildAnswerForm(text: string, photo: PickedFile | null): FormData {
  const form = photo ? buildPhotoForm(photo) : new FormData();
  form.append('text', text);
  return form;
}

/** UC-05 ve UC-12: şoförün adımları, işverenin onayı ya da itirazı. */
export const deliveryApi = {
  loaded: (jobId: string, photo: PickedFile, occurredAt?: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/loaded${at(occurredAt)}`, { method: 'POST', form: buildPhotoForm(photo), token })),
  inTransit: (jobId: string, occurredAt?: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/in-transit${at(occurredAt)}`, { method: 'POST', token })),
  arrived: (jobId: string, occurredAt?: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/arrived${at(occurredAt)}`, { method: 'POST', token })),
  delay: (jobId: string, estimatedArrival: string, reason: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/delay`, { method: 'POST', body: { estimatedArrival, reason }, token })),
  delivered: (jobId: string, photo: PickedFile, occurredAt?: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/delivered${at(occurredAt)}`, { method: 'POST', form: buildPhotoForm(photo), token })),
  confirm: (jobId: string) => withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/confirm`, { method: 'POST', token })),
  dispute: (jobId: string, reason: DisputeReason, description: string) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/dispute`, { method: 'POST', body: { reason, description }, token })),
  answer: (jobId: string, text: string, photo: PickedFile | null) =>
    withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/dispute/respond`, { method: 'POST', form: buildAnswerForm(text, photo), token })),
  withdraw: (jobId: string) => withAccessToken((token) => apiRequest<Job>(`/jobs/${id(jobId)}/dispute/withdraw`, { method: 'POST', token })),
};
