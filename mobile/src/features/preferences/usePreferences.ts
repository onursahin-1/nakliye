import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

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
