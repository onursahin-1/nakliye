import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiRequest } from '../../api/client'
import type { UserDetail, UserListItem, UserListResult, UserRole, UserStatus } from '../../api/types'

export const USERS_KEY = ['admin', 'users'] as const

export type UserFilters = { role: UserRole | null; status: UserStatus | null; query: string; page: number }

export function usersPath(filters: UserFilters): string {
  const params = new URLSearchParams()
  if (filters.role) params.set('role', filters.role)
  if (filters.status) params.set('status', filters.status)
  if (filters.query.trim()) params.set('q', filters.query.trim())
  if (filters.page > 1) params.set('page', String(filters.page))
  const text = params.toString()
  return text ? `/admin/users?${text}` : '/admin/users'
}

export function useUsers(filters: UserFilters) {
  return useQuery({
    queryKey: [...USERS_KEY, filters],
    queryFn: ({ signal }) => apiRequest<UserListResult>(usersPath(filters), { signal }),
    // Arama yazılırken liste boşalıp dolmasın: yeni sonuç gelene kadar öncekiler kalır.
    placeholderData: keepPreviousData,
  })
}

export function useUser(userId: string) {
  return useQuery({
    queryKey: [...USERS_KEY, 'detail', userId],
    queryFn: ({ signal }) => apiRequest<UserDetail>(`/admin/users/${userId}`, { signal }),
  })
}

/** Hesap işlemleri; her biri listeyi ve onay kuyruğunu yeniden okutur. */
export function useAccountActions(userId: string) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: ['admin'] })
  const setDetail = (detail: UserDetail) => client.setQueryData([...USERS_KEY, 'detail', userId], detail)

  return {
    suspend: useMutation({
      mutationFn: (reason: string) => apiRequest<UserDetail>(`/admin/users/${userId}/suspend`, { method: 'POST', body: { reason } }),
      onSuccess: setDetail,
      onSettled: refresh,
    }),
    reactivate: useMutation({
      mutationFn: () => apiRequest<UserDetail>(`/admin/users/${userId}/reactivate`, { method: 'POST' }),
      onSuccess: setDetail,
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: (reason: string) => apiRequest<void>(`/admin/users/${userId}/delete`, { method: 'POST', body: { reason } }),
      onSettled: refresh,
    }),
  }
}

/** UC-06 5a: kullanıcının aldığı puan; gizlenmiş yorum da görünür. */
export type AdminRating = {
  id: string
  jobId: string
  raterName: string
  overall: number
  timeliness: number
  communication: number
  reliability: number
  comment: string | null
  commentHidden: boolean
  createdAt: string
}

const ratingsKey = (userId: string) => [...USERS_KEY, 'ratings', userId] as const

export function useUserRatings(userId: string) {
  return useQuery({
    queryKey: ratingsKey(userId),
    queryFn: ({ signal }) => apiRequest<AdminRating[]>(`/admin/users/${userId}/ratings`, { signal }),
  })
}

/** Yorumu gizler ya da yeniden yayınlar; sunucunun döndürdüğü kayıt listede hemen yerine konur. */
export function useCommentVisibility(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ ratingId, hide }: { ratingId: string; hide: boolean }) =>
      apiRequest<AdminRating>(`/admin/ratings/${ratingId}/${hide ? 'hide' : 'show'}-comment`, { method: 'POST' }),
    onSuccess: (updated) =>
      client.setQueryData<AdminRating[]>(ratingsKey(userId), (list) => list?.map((item) => (item.id === updated.id ? updated : item))),
  })
}

export function useAddAdmin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (phone: string) => apiRequest<UserListItem>('/admin/admins', { method: 'POST', body: { phone } }),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  })
}
