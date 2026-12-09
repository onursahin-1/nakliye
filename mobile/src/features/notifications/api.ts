import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/api/client';
import { useRefreshInterval } from '@/features/realtime/realtimeStore';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (FR-16). Tür, dokununca hangi ekranın açılacağını belirler. */
export type NotificationKind =
  | 'listingMatch'
  | 'returnLoadMatch'
  | 'requestReceived'
  | 'matched'
  | 'requestClosed'
  | 'offerReceived'
  | 'offerDeclined'
  | 'listingRevised'
  | 'listingCancelled'
  | 'jobProgress'
  | 'paymentReleased'
  | 'ratingDue'
  | 'messageReceived'
  | 'disputeOpened'
  | 'disputeAnswered'
  | 'disputeDecided'
  | 'accountReviewed';

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  jobId: string | null;
  listingId: string | null;
  createdAt: string;
  readAt: string | null;
};

export type Inbox = { unread: number; items: NotificationItem[] };

export const INBOX_KEY = ['notifications'] as const;

/** Anlık olay kanalı kapalıyken (ağ, eski sunucu) zil rozeti bu aralıkla güncellenir; açıkken 2 dk'da bir. */
const REFRESH_MS = 30_000;

const id = (value: string) => encodeURIComponent(value);

export const notificationsApi = {
  inbox: () => withAccessToken((token) => apiRequest<Inbox>('/notifications', { token })),
  markRead: (notificationId: string) =>
    withAccessToken((token) => apiRequest<void>(`/notifications/${id(notificationId)}/read`, { method: 'POST', token })),
  readAll: () => withAccessToken((token) => apiRequest<void>('/notifications/read-all', { method: 'POST', token })),
  /** Çıkışta silme authStore'dadır (signOut). */
  registerToken: (pushToken: string) =>
    withAccessToken((token) => apiRequest<void>('/notifications/push-token', { method: 'PUT', body: { token: pushToken }, token })),
};

export function useInbox() {
  const refetchInterval = useRefreshInterval(REFRESH_MS);
  return useQuery({ queryKey: INBOX_KEY, queryFn: notificationsApi.inbox, refetchInterval });
}

/** Okundu işareti ekranda hemen görünür; sunucu yanıtı gelince liste yeniden alınır. */
function markLocally(inbox: Inbox | undefined, notificationId: string | null): Inbox | undefined {
  if (!inbox) return inbox;
  const now = new Date().toISOString();
  const items = inbox.items.map((item) => (item.readAt || (notificationId && item.id !== notificationId) ? item : { ...item, readAt: now }));
  return { unread: items.filter((item) => !item.readAt).length, items };
}

export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: (notificationId: string) => client.setQueryData<Inbox>(INBOX_KEY, (inbox) => markLocally(inbox, notificationId)),
    onSettled: () => client.invalidateQueries({ queryKey: INBOX_KEY }),
  });
}

export function useReadAll() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.readAll,
    onMutate: () => client.setQueryData<Inbox>(INBOX_KEY, (inbox) => markLocally(inbox, null)),
    onSettled: () => client.invalidateQueries({ queryKey: INBOX_KEY }),
  });
}
