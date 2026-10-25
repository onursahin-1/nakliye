import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/stores/authStore';

import { onboardingApi, type OnboardingView } from './api';

export const ONBOARDING_KEY = ['onboarding'] as const;

/** Belge ekranı ve başvuru durumu için ortak sorgu. Kullanıcı bilgisi oturum deposuna da yazılır. */
export function useOnboarding() {
  const setUser = useAuthStore((state) => state.setUser);
  const query = useQuery({ queryKey: ONBOARDING_KEY, queryFn: onboardingApi.get });

  useEffect(() => {
    if (query.data) setUser(query.data.user);
  }, [query.data, setUser]);

  return query;
}

export function useOnboardingCache() {
  const client = useQueryClient();
  return {
    refresh: () => client.invalidateQueries({ queryKey: ONBOARDING_KEY }),
    set: (view: OnboardingView) => client.setQueryData(ONBOARDING_KEY, view),
  };
}
