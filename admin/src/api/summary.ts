import { useQuery } from '@tanstack/react-query'

import { apiRequest } from './client'
import type { AdminSummary } from './types'

/** Karar veren her mutasyon bu anahtarı yeniden okutur; "Bugün karar" ve emanet hemen güncellenir. */
export const SUMMARY_KEY = ['admin', 'summary'] as const

/** Panelin özet sayıları (PR #62); kuyruk gibi her dakika yenilenir. */
export function useAdminSummary() {
  return useQuery({
    queryKey: SUMMARY_KEY,
    queryFn: ({ signal }) => apiRequest<AdminSummary>('/admin/summary', { signal }),
    refetchInterval: 60_000,
  })
}
