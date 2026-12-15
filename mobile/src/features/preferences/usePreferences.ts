import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { preferencesApi, type PreferencesInput } from './api';

export const PREFERENCES_KEY = ['preferences'] as const;

export function usePreferences(enabled = true) {
  return useQuery({ queryKey: PREFERENCES_KEY, queryFn: preferencesApi.get, enabled });
}

export function useSavePreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PreferencesInput) => preferencesApi.save(input),
    onSuccess: (view) => client.setQueryData(PREFERENCES_KEY, view),
  });
}

/**
 * "Uygula · 27 ilan": düzenlenen tercihlere uyan ilan sayısı. Girdi eksikse (plaka, dorse) sorulmaz;
 * yeni sayı gelene kadar öncekisi gösterilir. Sunucu eskiyse ya da istek düşerse sayı gösterilmez.
 */
export function usePreferencesPreview(input: PreferencesInput | null) {
  return useQuery({
    queryKey: [...PREFERENCES_KEY, 'preview', input],
    queryFn: () => preferencesApi.preview(input!),
    enabled: input !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  });
}
