import { create } from 'zustand';

/**
 * Yalnızca istemcide yaşayan oturum durumu (Zustand).
 * Sunucudan gelen veri (ilanlar, işler, puanlar) burada tutulmaz; TanStack Query'de durur.
 */
export type UserRole = 'driver' | 'shipper';

type SessionState = {
  role: UserRole | null;
  setRole: (role: UserRole) => void;
  reset: () => void;
};

export const useSessionStore = create<SessionState>()((set) => ({
  role: null,
  setRole: (role) => set({ role }),
  reset: () => set({ role: null }),
}));
