import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ApplicationDetail } from '../../api/types'
import { setSession } from '../../auth/session'
import {
  bodyOf,
  DRIVER_ID,
  fileRoutes,
  mockApi,
  problem,
  renderWithQuery,
  sampleDetail,
  sampleDocument,
  sampleSession,
  sampleSummary,
  SHIPPER_ID,
  type MockResponse,
} from '../../test/helpers'
import { ReviewPage } from './ReviewPage'

function open(detail: ApplicationDetail, extra: Record<string, MockResponse> = {}) {
  setSession(sampleSession())
  const fetchMock = mockApi({
    [`GET /admin/applications/${detail.userId}`]: { body: detail },
    'GET /admin/applications': { body: [sampleSummary({ userId: SHIPPER_ID })] },
    ...fileRoutes(detail),
    ...extra,
  })
  renderWithQuery(<ReviewPage userId={detail.userId} />)
  return fetchMock
}

const card = (title: string) => screen.getByText(title, { selector: '.decision-title strong' }).closest('.decision-card') as HTMLElement

describe('ReviewPage', () => {
  it('shows the document image and lets the admin flip pages', async () => {
    open(sampleDetail())

    const image = await screen.findByRole('img', { name: 'Sürücü belgesi, ön yüz' })
    expect(image.getAttribute('src')).toMatch(/^blob:/)

    fireEvent.click(screen.getByRole('button', { name: 'Arka yüz' }))
    expect(await screen.findByRole('img', { name: 'Sürücü belgesi, arka yüz' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Yakınlaştır' }))
    fireEvent.click(screen.getByRole('button', { name: /Döndür/ }))
    expect(screen.getByText('125%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Sürücü belgesi, arka yüz' })).toHaveStyle({ transform: 'scale(1.25) rotate(90deg)' })
  })

  it('approving every document opens the account', async () => {
    const fetchMock = open(sampleDetail(), {
      [`POST /admin/applications/${DRIVER_ID}/decision`]: { body: { userId: DRIVER_ID, status: 'active' } },
    })
    await screen.findByRole('heading', { name: 'Mehmet Demir' })
    const send = screen.getByRole('button', { name: 'Kararı gönder' })
    expect(send).toBeDisabled()
    expect(screen.getByText(/Karar vermek için 2 belge kaldı/)).toBeInTheDocument()

    fireEvent.click(within(card('Sürücü belgesi')).getByRole('button', { name: 'Onayla' }))
    fireEvent.click(within(card('SRC belgesi')).getByRole('button', { name: 'Onayla' }))
    fireEvent.click(screen.getByRole('button', { name: 'Onayla ve hesabı aç' }))

    expect(await screen.findByText('Mehmet Demir artık aktif')).toBeInTheDocument()
    expect(bodyOf(fetchMock, `POST /admin/applications/${DRIVER_ID}/decision`)).toEqual({
      decisions: [
        { type: 'driverLicense', approve: true, reason: null },
        { type: 'src', approve: true, reason: null },
      ],
    })
    expect(await screen.findByRole('link', { name: 'Sıradaki başvuru' })).toHaveAttribute('href', `#/basvuru/${SHIPPER_ID}`)
  })

  it('rejecting needs a reason, which is sent to the user', async () => {
    const fetchMock = open(sampleDetail(), {
      [`POST /admin/applications/${DRIVER_ID}/decision`]: { body: { userId: DRIVER_ID, status: 'rejected' } },
    })
    await screen.findByRole('heading', { name: 'Mehmet Demir' })

    fireEvent.click(within(card('Sürücü belgesi')).getByRole('button', { name: 'Onayla' }))
    fireEvent.click(within(card('SRC belgesi')).getByRole('button', { name: 'Reddet' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reddet ve gerekçeleri gönder' }))

    expect(screen.getByText('Gerekçe yaz ya da hazır gerekçelerden birini seç.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Fotoğraf okunmuyor' }))
    const note = screen.getByLabelText('Kullanıcıya gösterilecek açıklama')
    expect(note).toHaveValue('Fotoğraf bulanık; belge üzerindeki bilgiler okunmuyor. Işıklı bir yerde yeniden çek.')
    fireEvent.change(note, { target: { value: 'Belge numarası okunmuyor.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reddet ve gerekçeleri gönder' }))

    expect(await screen.findByText('Başvuru reddedildi')).toBeInTheDocument()
    expect(bodyOf(fetchMock, `POST /admin/applications/${DRIVER_ID}/decision`)).toEqual({
      decisions: [
        { type: 'driverLicense', approve: true, reason: null },
        { type: 'src', approve: false, reason: 'Belge numarası okunmuyor.' },
      ],
    })
  })

  it('reports when another admin decided first', async () => {
    open(sampleDetail(), {
      [`POST /admin/applications/${DRIVER_ID}/decision`]: problem(
        409,
        'Bu başvuru başka bir yönetici tarafından sonuçlandırıldı ya da artık inceleme beklemiyor.',
        'conflict',
      ),
    })
    await screen.findByRole('heading', { name: 'Mehmet Demir' })

    fireEvent.click(within(card('Sürücü belgesi')).getByRole('button', { name: 'Onayla' }))
    fireEvent.click(within(card('SRC belgesi')).getByRole('button', { name: 'Onayla' }))
    fireEvent.click(screen.getByRole('button', { name: 'Onayla ve hesabı aç' }))

    expect(await screen.findByText(/başka bir yönetici tarafından sonuçlandırıldı.*Kararın kaydedilmedi/)).toBeInTheDocument()
  })

  it('does not allow approving an expired document', async () => {
    open(sampleDetail({ documents: [sampleDocument({ validUntil: '2020-01-01' })] }))
    await screen.findByRole('heading', { name: 'Mehmet Demir' })

    expect(within(card('Sürücü belgesi')).getByRole('button', { name: 'Onayla' })).toBeDisabled()
    expect(screen.getByText('Süresi dolmuş: onaylanamaz, gerekçeyle reddet.')).toBeInTheDocument()
  })

  it('shows company details, tax number check and PDF viewer for a shipper', async () => {
    open(
      sampleDetail({
        userId: SHIPPER_ID,
        role: 'shipper',
        fullName: 'Elif Arslan',
        company: { name: 'Kuzey Lojistik Ltd. Şti.', taxNumber: '1234567891', taxNumberValid: false },
        documents: [
          sampleDocument({ type: 'taxCertificate', validUntil: null, files: [{ index: 0, contentType: 'application/pdf', sizeBytes: 64_000 }] }),
        ],
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Kuzey Lojistik Ltd. Şti.' })).toBeInTheDocument()
    expect(screen.getByText('Kontrol hanesi tutmuyor')).toBeInTheDocument()
    expect(await screen.findByLabelText('Vergi levhası, sayfa 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Döndür/ })).not.toBeInTheDocument()
  })

  it('marks a resubmission, locks earlier approvals and shows the history', async () => {
    const submittedAt = new Date(Date.now() - 3_600_000).toISOString()
    open(
      sampleDetail({
        submittedAt,
        documents: [
          sampleDocument({ status: 'approved', reviewedAt: '2026-10-22T08:20:00Z' }),
          sampleDocument({ id: 'f0000000-0000-0000-0000-000000000002', type: 'src', validUntil: null }),
        ],
        history: [
          { type: 'driverLicense', approved: true, reason: null, reviewedAt: '2026-10-22T08:20:00Z', adminPhone: '+905550000000' },
          { type: 'src', approved: false, reason: 'Fotoğraf bulanık.', reviewedAt: '2026-10-22T08:20:00Z', adminPhone: '+905550000000' },
        ],
      }),
    )

    expect(await screen.findByText('Yeniden gönderim')).toBeInTheDocument()
    expect(within(card('Sürücü belgesi')).queryByRole('button', { name: 'Onayla' })).not.toBeInTheDocument()
    expect(within(card('Sürücü belgesi')).getByText(/yeniden incelenmez/)).toBeInTheDocument()
    expect(screen.getByText(/SRC belgesi reddedildi: "Fotoğraf bulanık."/)).toBeInTheDocument()
    expect(screen.getByText('0 / 1 belge için karar verildi')).toBeInTheDocument()
  })

  it('H26: reopening an application asks the server again, even if a fresh copy is cached', async () => {
    // Yönetici reddetti; kullanıcı 30 sn içinde düzeltip yeniden gönderdi. Önbellekte "inceleme beklemiyor" duruyor.
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })
    const pending = sampleDetail()
    client.setQueryData(['admin', 'applications', pending.userId], { ...pending, underReview: false })
    setSession(sampleSession())
    mockApi({ [`GET /admin/applications/${pending.userId}`]: { body: pending }, ...fileRoutes(pending) })

    render(
      <QueryClientProvider client={client}>
        <ReviewPage userId={pending.userId} />
      </QueryClientProvider>,
    )

    expect((await screen.findAllByRole('button', { name: 'Onayla' })).length).toBeGreaterThan(0)
    client.clear()
  })

  it('shows a closed application without decision buttons', async () => {
    open(sampleDetail({ status: 'active', underReview: false, documents: [sampleDocument({ status: 'approved' })] }))

    expect(await screen.findByText('Bu başvuru onaylandı; hesap aktif.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Onayla' })).not.toBeInTheDocument()
  })

  it('shows not found for an unknown application', async () => {
    setSession(sampleSession())
    mockApi({ [`GET /admin/applications/${DRIVER_ID}`]: problem(404, 'Başvuru bulunamadı.', 'not_found') })
    renderWithQuery(<ReviewPage userId={DRIVER_ID} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Başvuru bulunamadı.')
  })

  it('reviews a later document of an active account without changing the account', async () => {
    let current = sampleDetail({
      status: 'active',
      kind: 'documentUpdate',
      documents: [
        sampleDocument({ status: 'approved', reviewedAt: '2026-10-22T08:20:00Z' }),
        sampleDocument({ id: 'f0000000-0000-0000-0000-000000000003', type: 'adr', files: [{ index: 0, contentType: 'image/jpeg', sizeBytes: 9_000 }] }),
      ],
    })
    const after = { ...current, underReview: false, documents: current.documents.map((d) => ({ ...d, status: 'rejected' as const })) }
    setSession(sampleSession())
    mockApi({
      [`GET /admin/applications/${DRIVER_ID}`]: () => ({ body: current }),
      'GET /admin/applications': { body: [] },
      ...fileRoutes(current),
      [`POST /admin/applications/${DRIVER_ID}/decision`]: () => {
        current = after
        return { body: { userId: DRIVER_ID, status: 'active' } }
      },
    })
    renderWithQuery(<ReviewPage userId={DRIVER_ID} />)

    expect(await screen.findByText('Belge güncelleme')).toBeInTheDocument()
    fireEvent.click(within(card('ADR belgesi')).getByRole('button', { name: 'Reddet' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fotoğraf okunmuyor' }))
    expect(screen.getByText(/hesap açık kalır/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reddet ve gerekçeyi gönder' }))

    expect(await screen.findByText('Belge reddedildi')).toBeInTheDocument()
    expect(screen.getByText('Gerekçe kullanıcıya iletildi; hesap açık kalır.')).toBeInTheDocument()
  })
})
