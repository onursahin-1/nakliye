import { create } from 'zustand';

type RealtimeState = { connected: boolean; setConnected: (connected: boolean) => void };

/** Anlık olay kanalı açık mı? Açıkken listeler seyrek yoklanır; kapalıyken eskisi gibi 30 sn'de bir. */
export const useRealtimeStore = create<RealtimeState>()((set) => ({
  connected: false,
  setConnected: (connected) => set({ connected }),
}));

/** Kanal açıkken yoklama yalnızca yedek: sinyal kaçarsa en geç bu sürede yine güncellenir. */
export const CONNECTED_REFRESH_MS = 120_000;

/** Yoklama aralığı: kanal açıksa 2 dk, değilse verilen aralık. */
export function useRefreshInterval(fallbackMs: number): number {
  const connected = useRealtimeStore((state) => state.connected);
  return connected ? Math.max(fallbackMs, CONNECTED_REFRESH_MS) : fallbackMs;
}
