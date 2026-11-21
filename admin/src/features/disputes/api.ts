import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { apiBlob, apiRequest } from '../../api/client'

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
  })
}

export function useDisputeDecision(jobId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: DecisionBody) => apiRequest<DisputedJob>(`/admin/disputes/${jobId}/decision`, { method: 'POST', body }),
    // Sunucunun döndürdüğü sonuç ekrana yazılır; kuyruk yeniden okunur.
    onSuccess: (job) => client.setQueryData([...DISPUTES_KEY, jobId], job),
    onSettled: () => client.invalidateQueries({ queryKey: DISPUTES_KEY, exact: true }),
  })
}

type PhotoState = { url: string | null; error: boolean }

/** Durum geçmişindeki fotoğrafı oturumla indirir; adres bileşen kapanınca bellekten silinir. */
export function useEventPhoto(jobId: string, eventId: string): PhotoState {
  const [state, setState] = useState<PhotoState & { key: string }>({ key: eventId, url: null, error: false })
  useEffect(() => {
    const controller = new AbortController()
    let url: string | null = null
    apiBlob(`/admin/disputes/${jobId}/events/${eventId}/photo`, controller.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob)
        setState({ key: eventId, url, error: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key: eventId, url: null, error: true })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [jobId, eventId])
  return state.key === eventId ? state : { url: null, error: false }
}
