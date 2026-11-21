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

export function useMyJobs(enabled = true) {
  return useQuery({ queryKey: MY_JOBS_KEY, queryFn: matchingApi.myJobs, enabled });
}

export function useJob(jobId: string) {
  return useQuery({ queryKey: ['matching', 'job', jobId], queryFn: () => matchingApi.job(jobId) });
}

export type DeliveryAction =
  | { kind: 'loaded'; photo: PickedFile }
  | { kind: 'inTransit' }
  | { kind: 'delivered'; photo: PickedFile }
  | { kind: 'confirm' }
  | { kind: 'dispute'; reason: DisputeReason; description: string }
  | { kind: 'answer'; text: string; photo: PickedFile | null }
  | { kind: 'withdraw' };

function runDelivery(jobId: string, action: DeliveryAction): Promise<Job> {
  switch (action.kind) {
    case 'loaded':
      return deliveryApi.loaded(jobId, action.photo);
    case 'inTransit':
      return deliveryApi.inTransit(jobId);
    case 'delivered':
      return deliveryApi.delivered(jobId, action.photo);
    case 'confirm':
      return deliveryApi.confirm(jobId);
    case 'answer':
      return deliveryApi.answer(jobId, action.text, action.photo);
    case 'withdraw':
      return deliveryApi.withdraw(jobId);
    default:
      return deliveryApi.dispute(jobId, action.reason, action.description);
  }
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
