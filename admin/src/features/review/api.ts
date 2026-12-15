import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { apiBlob, apiRequest } from '../../api/client'
import { SUMMARY_KEY } from '../../api/summary'
import type { ApplicationDetail, ApplicationSummary, DecisionItem, DecisionResult } from '../../api/types'

export const QUEUE_KEY = ['admin', 'applications'] as const

/** Onay kuyruğu; her dakika yenilenir. */
export function useQueue() {
  return useQuery({
    queryKey: QUEUE_KEY,
    queryFn: ({ signal }) => apiRequest<ApplicationSummary[]>('/admin/applications', { signal }),
    refetchInterval: 60_000,
  })
}

/**
 * H26: başvuru her açılışta sunucudan yeniden okunur. Yönetici kararı kendi gördüğü belgelere göre verir; önbellek
 * 30 sn taze sayıldığı için kullanıcı düzeltip yeniden gönderdiyse sayfa "inceleme beklemiyor" diye eski hâliyle açılıyordu.
 */
export function useApplication(userId: string) {
  return useQuery({
    queryKey: [...QUEUE_KEY, userId],
    queryFn: ({ signal }) => apiRequest<ApplicationDetail>(`/admin/applications/${userId}`, { signal }),
    refetchOnMount: 'always',
  })
}

export function useDecision(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (decisions: DecisionItem[]) =>
      apiRequest<DecisionResult>(`/admin/applications/${userId}/decision`, { method: 'POST', body: { decisions } }),
    // Başarıda da çakışmada da kuyruk, başvuru ve "Bugün karar" güncel hâliyle yeniden okunur.
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: QUEUE_KEY }), client.invalidateQueries({ queryKey: SUMMARY_KEY })]),
  })
}

type FileState = { url: string | null; error: boolean }

/**
 * Belge dosyasını oturumla indirip geçici bir adres (blob URL) verir.
 * Dosya şifreli depodan sunucu üzerinden gelir; adres bileşen kapanınca bellekten silinir.
 */
export function useDocumentFile(documentId: string, index: number): FileState {
  const key = `${documentId}/${index}`
  const [state, setState] = useState<FileState & { key: string }>({ key, url: null, error: false })

  useEffect(() => {
    const controller = new AbortController()
    let url: string | null = null
    apiBlob(`/admin/documents/${documentId}/files/${index}`, controller.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob)
        setState({ key, url, error: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, url: null, error: true })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [documentId, index, key])

  // Başka bir dosyaya geçildiyse eski dosyanın durumu gösterilmez.
  return state.key === key ? state : { url: null, error: false }
}
