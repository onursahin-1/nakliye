import { create } from 'zustand';

import { ApiError, apiRequest } from '@/api/client';
import { authApi, type Session, type UserInfo } from '@/features/auth/api';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { pushTokenMemory } from '@/features/notifications/pushToken';

/**
 * Oturum durumu (Zustand). Sunucudan gelen iş verisi (ilanlar, işler) burada değil TanStack Query'de durur.
 *
 * - status "loading": uygulama açılırken kayıtlı yenileme token'ı deneniyor.
 * - signup: giriş/kayıt akışının ekranlar arası taşınan bilgisi (numara, kayıt bileti, kod bekleme süresi).
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export type SignupState = {
  phone: string | null;
  resendAvailableAt: string | null;
  devCode: string | null;
  registrationToken: string | null;
};

type AuthState = {
  status: AuthStatus;
  accessToken: string | null;
  user: UserInfo | null;
  signup: SignupState;
  /** Kayıt yeni tamamlandı: ana ekran açılınca belge ekranına geçilir (UC-07 adım 5). */
  justRegistered: boolean;
  setJustRegistered: (value: boolean) => void;
  updateSignup: (patch: Partial<SignupState>) => void;
  setSession: (session: Session) => Promise<void>;
  setUser: (user: UserInfo) => void;
  restore: () => Promise<void>;
  refresh: () => Promise<string | null>;
  signOut: () => Promise<void>;
};

const EMPTY_SIGNUP: SignupState = { phone: null, resendAvailableAt: null, devCode: null, registrationToken: null };

/**
 * FR-16: çıkışta bu telefon sunucudan silinir; hesaptan çıkılan telefona o hesabın bildirimleri gitmez. Oturum
 * kapanırken yenileme denenmez (yenileme hatası da çıkış yaptırır); başarısızsa bir sonraki girişte token yeni hesaba taşınır.
 */
async function forgetPushToken(accessToken: string | null) {
  const pushToken = pushTokenMemory.get();
  pushTokenMemory.set(null);
  if (!pushToken || !accessToken) return;
  await apiRequest<void>('/notifications/push-token/remove', { method: 'POST', body: { token: pushToken }, token: accessToken }).catch(() => undefined);
}

/** Aynı anda gelen birden çok 401 tek bir yenileme isteğini paylaşır. */
let refreshInFlight: Promise<string | null> | null = null;

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'loading',
  accessToken: null,
  user: null,
  signup: EMPTY_SIGNUP,
  justRegistered: false,

  setJustRegistered: (value) => set({ justRegistered: value }),

  updateSignup: (patch) => set((state) => ({ signup: { ...state.signup, ...patch } })),

  setSession: async (session) => {
    await tokenStorage.setRefreshToken(session.refreshToken);
    set({ status: 'signedIn', accessToken: session.accessToken, user: session.user, signup: EMPTY_SIGNUP });
  },

  setUser: (user) => set({ user }),

  restore: async () => {
    const token = await get().refresh();
    if (!token) set({ status: 'signedOut' });
  },

  refresh: () => {
    refreshInFlight ??= refreshSession(get().setSession, get().signOut).finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  },

  signOut: async () => {
    await forgetPushToken(get().accessToken);
    const stored = await tokenStorage.getRefreshToken();
    await tokenStorage.clear();
    set({ status: 'signedOut', accessToken: null, user: null, signup: EMPTY_SIGNUP, justRegistered: false });
    if (stored) await authApi.logout(stored).catch(() => undefined);
  },
}));

/** Kayıtlı yenileme token'ıyla yeni oturum alır. Token geçersizse oturumu kapatır; ağ hatasında token'ı korur. */
async function refreshSession(
  setSession: (session: Session) => Promise<void>,
  signOut: () => Promise<void>,
): Promise<string | null> {
  const stored = await tokenStorage.getRefreshToken();
  if (!stored) return null;

  try {
    const session = await authApi.refresh(stored);
    await setSession(session);
    return session.accessToken;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await signOut();
    return null;
  }
}

/**
 * Oturum gerektiren istekler için: erişim token'ı ekler, 401 gelirse bir kez yenileyip tekrar dener.
 */
export async function withAccessToken<T>(call: (token: string) => Promise<T>): Promise<T> {
  const { accessToken, refresh } = useAuthStore.getState();
  if (accessToken) {
    try {
      return await call(accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
    }
  }

  const renewed = await refresh();
  if (!renewed) throw new ApiError(401, 'Oturumun sona erdi. Yeniden giriş yap.', 'unauthorized');
  return call(renewed);
}
