import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { apiBlob, apiRequest } from '../../api/client'
import { SUMMARY_KEY } from '../../api/summary'

/** Backend sözleşmesi (UC-14). */
export type DisputeReason = 'missingOrDamaged' | 'delay' | 'paymentDisagreement' | 'other'
export type DisputeDecision = 'fullPaymentToDriver' | 'partialPayment' | 'refundToShipper'
export type DisputeStatus = 'open' | 'resolved' | 'withdrawn'
export type Side = 'driver' | 'shipper'

export type DisputeQueueItem = {
  jobId: string
  pickupProvince: string
  deliveryProvince: string
  freight: number
  shipperName: string
  driverName: string
  reason: DisputeReason
  openedBy: Side
  openedAt: string
  responseDueAt: string
  responded: boolean
  canDecide: boolean
}

export type Dispute = {
  reason: DisputeReason
  description: string
  openedBy: Side
  openedAt: string
  responseDueAt: string
  responded: boolean
  status: DisputeStatus
  decision: DisputeDecision | null
  driverAmount: number | null
  shipperRefund: number | null
  decidedAt: string | null
}

export type JobEvent = { id: string; status: string; at: string; actor: Side | 'admin'; hasPhoto: boolean; note: string | null }

export type Party = { id: string; name: string; contactName: string | null; phone: string }

type Stop = { province: string; district: string; address: string; from: string; to: string }

/** Yöneticinin gördüğü iş; mobildeki iş görünümüyle aynı sözleşme. */
export type DisputedJob = {
  id: string
  status: string
  pickup: Stop
  delivery: Stop
  freight: number
  platformFee: number
  driverPayout: number
  shipper: Party
  driver: Party
  vehicle: { plate: string } | null
  events: JobEvent[]
  dispute: Dispute | null
}

export type DecisionBody = { decision: DisputeDecision; driverAmount: number | null; reason: string }

export const DISPUTES_KEY = ['admin', 'disputes'] as const

/** Karar bekleyen itirazlar; her dakika yenilenir. */
export function useDisputes() {
  return useQuery({
    queryKey: DISPUTES_KEY,
    queryFn: ({ signal }) => apiRequest<DisputeQueueItem[]>('/admin/disputes', { signal }),
    refetchInterval: 60_000,
  })
}

export function useDispute(jobId: string) {
  return useQuery({
    queryKey: [...DISPUTES_KEY, jobId],
    queryFn: ({ signal }) => apiRequest<DisputedJob>(`/admin/disputes/${jobId}`, { signal }),
    // H26: karar ekranı her açılışta güncel; karşı tarafın yanıtı ya da yeni kanıt önbellekte kaybolmasın.
    refetchOnMount: 'always',
  })
}

export function useDisputeDecision(jobId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: DecisionBody) => apiRequest<DisputedJob>(`/admin/disputes/${jobId}/decision`, { method: 'POST', body }),
    // Sunucunun döndürdüğü sonuç ekrana yazılır; kuyruk ve panel özeti (bugünün kararları, emanet) yeniden okunur.
    onSuccess: (job) => client.setQueryData([...DISPUTES_KEY, jobId], job),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: DISPUTES_KEY, exact: true }),
        client.invalidateQueries({ queryKey: SUMMARY_KEY }),
      ]),
  })
}

type PhotoState = { url: string | null; error: boolean }

/** Oturumla korunan fotoğrafı indirir; adres bileşen kapanınca bellekten silinir. */
function usePhoto(path: string): PhotoState {
  const [state, setState] = useState<PhotoState & { key: string }>({ key: path, url: null, error: false })
  useEffect(() => {
    const controller = new AbortController()
    let url: string | null = null
    apiBlob(path, controller.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob)
        setState({ key: path, url, error: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key: path, url: null, error: true })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])
  return state.key === path ? state : { url: null, error: false }
}

/** Durum geçmişindeki (teslim, itiraz) fotoğraf. */
export function useEventPhoto(jobId: string, eventId: string): PhotoState {
  return usePhoto(`/admin/disputes/${jobId}/events/${eventId}/photo`)
}

/** UC-13 yazışmasındaki fotoğraf. */
export function useMessagePhoto(jobId: string, messageId: string): PhotoState {
  return usePhoto(`/admin/disputes/${jobId}/messages/${messageId}/photo`)
}

export type Message = { id: string; mine: boolean; sender: Side; body: string; hasPhoto: boolean; sentAt: string; readAt: string | null }

/** UC-14 adım 5: itirazdaki işin yazışması (UC-13). */
export function useDisputeMessages(jobId: string) {
  return useQuery({
    queryKey: [...DISPUTES_KEY, jobId, 'messages'],
    queryFn: ({ signal }) => apiRequest<{ jobId: string; readOnly: boolean; messages: Message[] }>(`/admin/disputes/${jobId}/messages`, { signal }),
    refetchOnMount: 'always',
  })
}
