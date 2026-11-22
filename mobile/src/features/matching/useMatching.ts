import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { MY_LISTINGS_KEY } from '@/features/listings/useListings';

import type { PickedFile } from '@/features/onboarding/api';

import { type DisputeReason, type Job, deliveryApi, matchingApi } from './api';

export const MY_REQUESTS_KEY = ['matching', 'myRequests'] as const;
export const MY_JOBS_KEY = ['matching', 'myJobs'] as const;
const listingRequestsKey = (listingId: string) => ['matching', 'listingRequests', listingId] as const;

/** Bildirimler (FR-16) gelene kadar listeler kısa aralıklarla yenilenir. */
const REFRESH_MS = 30_000;

export function useMyRequests(enabled = true) {
  return useQuery({ queryKey: MY_REQUESTS_KEY, queryFn: matchingApi.myRequests, enabled, refetchInterval: REFRESH_MS });
}

export function useSendRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (listingId: string) => matchingApi.request(listingId),
    onSuccess: () => client.invalidateQueries({ queryKey: MY_REQUESTS_KEY }),
  });
}

export function useWithdrawRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => matchingApi.withdraw(requestId),
    onSuccess: () => client.invalidateQueries({ queryKey: MY_REQUESTS_KEY }),
  });
}

export function useListingRequests(listingId: string, enabled = true) {
  return useQuery({ queryKey: listingRequestsKey(listingId), queryFn: () => matchingApi.listingRequests(listingId), enabled, refetchInterval: REFRESH_MS });
}

export function useAnswerRequest(listingId: string) {
  const client = useQueryClient();
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: listingRequestsKey(listingId) }),
      client.invalidateQueries({ queryKey: MY_LISTINGS_KEY }),
      client.invalidateQueries({ queryKey: MY_JOBS_KEY }),
    ]);
  const approve = useMutation({ mutationFn: (requestId: string) => matchingApi.approve(listingId, requestId), onSettled: refresh });
  const reject = useMutation({ mutationFn: (requestId: string) => matchingApi.reject(listingId, requestId), onSettled: refresh });
  return { approve, reject };
}

const candidatesKey = (listingId: string) => ['matching', 'candidates', listingId] as const;

/** UC-10 adım 2: uygun şoförler. */
export function useCandidates(listingId: string) {
  return useQuery({ queryKey: candidatesKey(listingId), queryFn: () => matchingApi.candidates(listingId) });
}

/** UC-10 adım 4: teklif gider; liste ve ilanın talepleri yenilenir. */
export function useSendOffer(listingId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (driverId: string) => matchingApi.offer(listingId, driverId),
    onSettled: () =>
      Promise.all([client.invalidateQueries({ queryKey: candidatesKey(listingId) }), client.invalidateQueries({ queryKey: listingRequestsKey(listingId) })]),
  });
}

/** UC-10 adım 6 / 6a: şoför teklifi kabul eder ya da reddeder. */
export function useAnswerOffer() {
  const client = useQueryClient();
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: MY_REQUESTS_KEY }), client.invalidateQueries({ queryKey: MY_JOBS_KEY })]);
  const accept = useMutation({ mutationFn: (requestId: string) => matchingApi.acceptOffer(requestId), onSettled: refresh });
  const decline = useMutation({ mutationFn: (requestId: string) => matchingApi.declineOffer(requestId), onSettled: refresh });
  return { accept, decline };
}

export function useMyJobs(enabled = true) {
  return useQuery({ queryKey: MY_JOBS_KEY, queryFn: matchingApi.myJobs, enabled });
}

export function useJob(jobId: string) {
  return useQuery({ queryKey: ['matching', 'job', jobId], queryFn: () => matchingApi.job(jobId) });
}

export type DeliveryAction =
  | { kind: 'arrived' }
  | { kind: 'loaded'; photo: PickedFile }
  | { kind: 'inTransit' }
  | { kind: 'delivered'; photo: PickedFile }
  | { kind: 'delay'; estimatedArrival: string; reason: string }
  | { kind: 'confirm' }
  | { kind: 'dispute'; reason: DisputeReason; description: string }
  | { kind: 'answer'; text: string; photo: PickedFile | null }
  | { kind: 'withdraw' };

type Runner<K extends DeliveryAction['kind']> = (jobId: string, action: Extract<DeliveryAction, { kind: K }>) => Promise<Job>;

/** Adım türü → API çağrısı (switch yerine tablo: her yeni adım karmaşıklığı artırmaz). */
const RUNNERS: { [K in DeliveryAction['kind']]: Runner<K> } = {
  arrived: (jobId) => deliveryApi.arrived(jobId),
  loaded: (jobId, action) => deliveryApi.loaded(jobId, action.photo),
  inTransit: (jobId) => deliveryApi.inTransit(jobId),
  delivered: (jobId, action) => deliveryApi.delivered(jobId, action.photo),
  delay: (jobId, action) => deliveryApi.delay(jobId, action.estimatedArrival, action.reason),
  confirm: (jobId) => deliveryApi.confirm(jobId),
  dispute: (jobId, action) => deliveryApi.dispute(jobId, action.reason, action.description),
  answer: (jobId, action) => deliveryApi.answer(jobId, action.text, action.photo),
  withdraw: (jobId) => deliveryApi.withdraw(jobId),
};

function runDelivery(jobId: string, action: DeliveryAction): Promise<Job> {
  return (RUNNERS[action.kind] as Runner<DeliveryAction['kind']>)(jobId, action as never);
}

/** UC-05: her adım sunucunun döndürdüğü güncel işle ekranı yeniler. */
export function useDeliveryStep(jobId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: DeliveryAction) => runDelivery(jobId, action),
    onSuccess: (job) => {
      client.setQueryData(['matching', 'job', jobId], job);
      void client.invalidateQueries({ queryKey: MY_JOBS_KEY });
    },
  });
}
