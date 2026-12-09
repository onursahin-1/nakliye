import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { API_URL } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';

import { connectRealtime } from './connection';
import { useRealtimeStore } from './realtimeStore';

import type { RealtimeSignal } from './protocol';

/**
 * Sinyale göre yenilenecek veriler. Bildirim (talep, teklif, eşleşme, iş adımı, itiraz…) iş ve ilan listelerini de
 * değiştirdiği için onlar da yenilenir; mesaj yalnızca o yazışmayı ve zil rozetini etkiler.
 */
export function refreshFor(client: QueryClient, signal: RealtimeSignal): Promise<unknown> {
  const keys: (readonly unknown[])[] =
    signal.kind === 'message'
      ? [['notifications'], ...(signal.jobId ? [['messaging', signal.jobId]] : [])]
      : [['notifications'], ['matching'], ['listings', 'mine']];
  return Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}

/** Oturum açıkken anlık olay kanalını açık tutar; çıkışta kapatır. */
export function useRealtime() {
  const client = useQueryClient();
  const signedIn = useAuthStore((state) => state.status === 'signedIn');

  useEffect(() => {
    if (!signedIn) return undefined;
    const { setConnected } = useRealtimeStore.getState();
    return connectRealtime({
      apiUrl: API_URL,
      getToken: () => useAuthStore.getState().accessToken,
      onSignal: (signal) => void refreshFor(client, signal),
      onConnectedChange: setConnected,
    });
  }, [client, signedIn]);
}
