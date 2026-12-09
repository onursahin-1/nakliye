import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { MY_LISTINGS_KEY } from '@/features/listings/useListings';
import { useRefreshInterval } from '@/features/realtime/realtimeStore';
import { useAuthStore } from '@/stores/authStore';

import type { PickedFile } from '@/features/onboarding/api';

import { type DisputeReason, type Job, deliveryApi, matchingApi } from './api';
import { flushOfflineSteps, isOffline, isOfflineKind, keepPhoto, type OfflineKind, type SendStep, useOfflineQueue } from './offlineQueue';

export const MY_REQUESTS_KEY = ['matching', 'myRequests'] as const;
export const MY_JOBS_KEY = ['matching', 'myJobs'] as const;
const listingRequestsKey = (listingId: string) => ['matching', 'listingRequests', listingId] as const;

/** Anlık olay kanalı kapalıyken listeler bu aralıkla yenilenir; açıkken 2 dk'da bir (yedek). */
const REFRESH_MS = 30_000;

/**
 * H22: ekran her açılışta güncel listeyi sorar. Önbellek 30 sn taze sayıldığı için talep gönderildikten hemen sonra
 * onaylanırsa liste eski (işsiz) hâliyle açılıyor, onaylı talebe dokunan şoför yayından kalkmış ilana gidiyordu.
 */
export function useMyRequests(enabled = true) {
  const refetchInterval = useRefreshInterval(REFRESH_MS);
  return useQuery({ queryKey: MY_REQUESTS_KEY, queryFn: matchingApi.myRequests, enabled, refetchInterval, refetchOnMount: 'always' });
}

/**
 * `onSent`: talep gidince, liste yenilenmeden ÖNCE çağrılır. Ekran onay animasyonunu burada başlatır; yenileme
 * bitince "İşi al" bölümü yerini "Talebin iletildi"ye bırakacağı için `mutate(…, { onSuccess })` geç kalır.
 */
export function useSendRequest(onSent?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (listingId: string) => matchingApi.request(listingId),
    onSuccess: () => {
      onSent?.();
      return client.invalidateQueries({ queryKey: MY_REQUESTS_KEY });
    },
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
  const refetchInterval = useRefreshInterval(REFRESH_MS);
  return useQuery({ queryKey: listingRequestsKey(listingId), queryFn: () => matchingApi.listingRequests(listingId), enabled, refetchInterval });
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
/** `onSent(driverId)`: teklif gidince, aday listesi yenilenmeden önce çağrılır (onay animasyonu için). */
export function useSendOffer(listingId: string, onSent?: (driverId: string) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (driverId: string) => matchingApi.offer(listingId, driverId),
    onSuccess: (_data, driverId) => onSent?.(driverId),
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

/** UC-12 4a: kuyruktaki adım cihazdaki zamanıyla gönderilir. */
const QUEUED_RUNNERS: Record<OfflineKind, SendStep> = {
  arrived: (step) => deliveryApi.arrived(step.jobId, step.occurredAt),
  loaded: (step) => deliveryApi.loaded(step.jobId, step.photo as PickedFile, step.occurredAt),
  inTransit: (step) => deliveryApi.inTransit(step.jobId, step.occurredAt),
  delivered: (step) => deliveryApi.delivered(step.jobId, step.photo as PickedFile, step.occurredAt),
};

export const sendQueuedStep: SendStep = (step) => QUEUED_RUNNERS[step.kind](step);

/** Kuyruğu şimdi göndermeyi dener; gönderilen her adım ekrandaki işi ve iş listesini yeniler. */
export function useFlushOfflineSteps(): () => void {
  const client = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? '');
  return useCallback(() => {
    if (!userId) return;
    void flushOfflineSteps(userId, sendQueuedStep, (job) => {
      client.setQueryData(['matching', 'job', job.id], job);
      void client.invalidateQueries({ queryKey: MY_JOBS_KEY });
    });
  }, [client, userId]);
}

const OFFLINE_RETRY_MS = 30_000;

/**
 * UC-12 4a: kuyruk uygulama açılınca yüklenir; açılışta, uygulamaya her dönüşte ve kuyruk boşalana dek
 * 30 saniyede bir gönderilir. Kök yerleşimde bir kez çalışır.
 */
export function useOfflineSync() {
  const flush = useFlushOfflineSteps();
  const pending = useOfflineQueue((state) => state.items.length);
  useEffect(() => {
    void useOfflineQueue.getState().load().then(flush);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') flush();
    });
    return () => subscription.remove();
  }, [flush]);
  useEffect(() => {
    if (pending === 0) return undefined;
    const timer = setInterval(flush, OFFLINE_RETRY_MS);
    return () => clearInterval(timer);
  }, [pending, flush]);
}

/**
 * Şoför adımı bağlantı yokken (ya da aynı işin önceki adımı hâlâ beklerken) dokunduğu anla kuyruğa girer;
 * null döner ve ekran adımı bekleyen olarak gösterir (UC-12 4a). Diğer adımlar doğrudan gönderilir.
 */
async function runOrQueue(jobId: string, userId: string, action: DeliveryAction, flush: () => void): Promise<Job | null> {
  if (!isOfflineKind(action.kind) || !userId) return runDelivery(jobId, action);
  const kind = action.kind;
  const occurredAt = new Date().toISOString();
  const queue = () => {
    useOfflineQueue.getState().enqueue({ userId, jobId, kind, occurredAt, photo: keepPhoto('photo' in action ? action.photo : null) });
    return null;
  };
  if (useOfflineQueue.getState().items.some((item) => item.jobId === jobId)) {
    queue();
    flush();
    return null;
  }
  try {
    return await runDelivery(jobId, action);
  } catch (error) {
    if (isOffline(error)) return queue();
    throw error;
  }
}

/** UC-05: her adım sunucunun döndürdüğü güncel işle ekranı yeniler. */
export function useDeliveryStep(jobId: string) {
  const client = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? '');
  const flush = useFlushOfflineSteps();
  return useMutation({
    // H24: bağlantı yokken de çalışır; çevrimdışı kuyruk bu durumu kendisi yönetir. Varsayılan "online" kipinde
    // TanStack Query, tarayıcı çevrimdışı deyince isteği duraklatıyor, adım sonsuza dek "yükleniyor"da kalıyordu.
    networkMode: 'always',
    mutationFn: (action: DeliveryAction) => runOrQueue(jobId, userId, action, flush),
    onSuccess: (job) => {
      if (!job) return;
      client.setQueryData(['matching', 'job', jobId], job);
      void client.invalidateQueries({ queryKey: MY_JOBS_KEY });
    },
  });
}
