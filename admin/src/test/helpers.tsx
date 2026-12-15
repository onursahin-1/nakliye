import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { vi } from 'vitest'

import type { AdminSummary, ApplicationDetail, ApplicationSummary, ReviewDocument, Session } from '../api/types'

/** file: ikili yanıt (belge dosyası) için içerik türü. */
export type MockResponse = { status?: number; body?: unknown; file?: string }
type Handler = MockResponse | ((init: RequestInit) => MockResponse)

/**
 * fetch'i "METHOD /yol" anahtarlarıyla sahteler. Eşleşmeyen istek testi düşürür,
 * böylece beklenmeyen bir API çağrısı gözden kaçmaz.
 */
export function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const key = `${init.method ?? 'GET'} ${url.pathname}`
    const handler = routes[key]
    if (!handler) throw new Error(`Beklenmeyen istek: ${key}`)
    const result = typeof handler === 'function' ? handler(init) : handler
    const status = result.status ?? 200
    // jsdom'un Blob'u Node'un Response'uyla uyumsuz; dosya içeriği metin olarak verilir.
    if (result.file) return new Response('dosya', { status, headers: { 'Content-Type': result.file } })
    const body = result.body === undefined ? null : JSON.stringify(result.body)
    return new Response(status === 204 ? null : body, { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function bodyOf(fetchMock: ReturnType<typeof mockApi>, key: string): unknown {
  const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method ?? 'GET'} ${new URL(String(input)).pathname}` === key)
  return call ? JSON.parse(String(call[1]?.body)) : undefined
}

export const problem = (status: number, detail: string, code = 'error'): MockResponse => ({ status, body: { status, detail, code } })

export function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString()

export function sampleSession(overrides: Partial<Session> = {}): Session {
  return {
    accessToken: 'access-1',
    accessTokenExpiresAt: inAnHour(),
    refreshToken: 'refresh-1',
    user: { id: 'a0000000-0000-0000-0000-000000000001', phone: '+905550000000', role: 'admin', status: 'active', fullName: null, submittedAt: null },
    ...overrides,
  }
}

export const DRIVER_ID = 'd0000000-0000-0000-0000-000000000001'
export const SHIPPER_ID = 'e0000000-0000-0000-0000-000000000001'

export function sampleSummary(overrides: Partial<ApplicationSummary> = {}): ApplicationSummary {
  return {
    userId: DRIVER_ID,
    role: 'driver',
    phone: '+905413826117',
    fullName: 'Mehmet Demir',
    companyName: null,
    taxNumber: null,
    submittedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    pendingDocuments: ['driverLicense', 'src'],
    resubmitted: false,
    kind: 'application',
    ...overrides,
  }
}

const nextYear = () => `${new Date().getFullYear() + 2}-08-12`

export function sampleDocument(overrides: Partial<ReviewDocument> = {}): ReviewDocument {
  return {
    id: 'f0000000-0000-0000-0000-000000000001',
    type: 'driverLicense',
    status: 'pending',
    validUntil: nextYear(),
    uploadedAt: '2026-10-25T11:00:00Z',
    reviewedAt: null,
    files: [
      { index: 0, contentType: 'image/jpeg', sizeBytes: 120_000 },
      { index: 1, contentType: 'image/jpeg', sizeBytes: 118_000 },
    ],
    ...overrides,
  }
}

export function sampleDetail(overrides: Partial<ApplicationDetail> = {}): ApplicationDetail {
  return {
    userId: DRIVER_ID,
    role: 'driver',
    status: 'pendingApproval',
    phone: '+905413826117',
    fullName: 'Mehmet Demir',
    submittedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    underReview: true,
    kind: 'application',
    company: null,
    documents: [
      sampleDocument(),
      sampleDocument({
        id: 'f0000000-0000-0000-0000-000000000002',
        type: 'src',
        validUntil: null,
        files: [{ index: 0, contentType: 'application/pdf', sizeBytes: 64_000 }],
      }),
    ],
    history: [],
    ...overrides,
  }
}

/** Görüntüleyicinin indirdiği dosyalar için yanıtlar (her belge, her sayfa). */
export function fileRoutes(detail: ApplicationDetail): Record<string, MockResponse> {
  const routes: Record<string, MockResponse> = {}
  for (const doc of detail.documents) {
    for (const file of doc.files) {
      routes[`GET /admin/documents/${doc.id}/files/${file.index}`] = { file: file.contentType }
    }
  }
  return routes
}

/** GET /admin/summary yanıtı (PR #62'deki örnek). */
export function sampleAdminSummary(overrides: Partial<AdminSummary> = {}): AdminSummary {
  return { day: '2026-12-14', applicationDecisions: 3, disputeDecisions: 1, totalDecisions: 4, heldInEscrow: 37_000, jobsInEscrow: 2, ...overrides }
}
