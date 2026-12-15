import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { setSession } from '../../auth/session'
import { mockApi, problem, renderWithQuery, sampleAdminSummary, sampleSession, sampleSummary, SHIPPER_ID } from '../../test/helpers'
import { QueuePage } from './QueuePage'

const late = sampleSummary({ submittedAt: new Date(Date.now() - 27 * 3_600_000).toISOString() })
const shipper = sampleSummary({
  userId: SHIPPER_ID,
  role: 'shipper',
  fullName: 'Elif Arslan',
  companyName: 'Kuzey Lojistik Ltd. Şti.',
  taxNumber: '1234567890',
  pendingDocuments: ['taxCertificate'],
  resubmitted: true,
})

describe('QueuePage', () => {
  it('lists applications with documents, wait time and a link to review', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [late, shipper] } })
    renderWithQuery(<QueuePage />)

    const rows = await screen.findAllByRole('row')
    const first = within(rows[1])
    expect(first.getByText('Mehmet Demir')).toBeInTheDocument()
    expect(first.getByText('+90 541 *** ** 17')).toBeInTheDocument()
    expect(first.getByText('Sürücü belgesi, SRC belgesi')).toBeInTheDocument()
    expect(first.getByText('27 sa')).toHaveClass('wait-late')
    expect(first.getByRole('link', { name: /İncele/ })).toHaveAttribute('href', `#/basvuru/${late.userId}`)

    const second = within(rows[2])
    expect(second.getByText('Kuzey Lojistik Ltd. Şti.')).toBeInTheDocument()
    expect(second.getByText('Yetkili: Elif Arslan · VKN 1234567890')).toBeInTheDocument()
    expect(second.getByText(/Yeniden gönderim/)).toBeInTheDocument()
    expect(second.getByText('2 sa')).not.toHaveClass('wait-late')
  })

  it('filters by role', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [late, shipper] } })
    renderWithQuery(<QueuePage />)
    await screen.findByText('Mehmet Demir')

    fireEvent.click(screen.getByRole('button', { name: 'İşveren · 1' }))

    expect(screen.queryByText('Mehmet Demir')).not.toBeInTheDocument()
    expect(screen.getByText('Kuzey Lojistik Ltd. Şti.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'İşveren · 1' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows an empty state when nothing waits', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [] } })
    renderWithQuery(<QueuePage />)

    expect(await screen.findByText('Bekleyen başvuru yok')).toBeInTheDocument()
  })

  it('shows the server error', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { status: 500, body: { detail: 'Sunucu hatası.' } } })
    renderWithQuery(<QueuePage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucu hatası.')
  })

  it('shows today\'s decisions and money in escrow from the summary', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [late] } })
    renderWithQuery(<QueuePage />)

    const strip = within(await screen.findByLabelText('Başvuru özeti'))
    expect(await strip.findByText('4')).toBeInTheDocument()
    expect(strip.getByText('3 başvuru · 1 itiraz')).toBeInTheDocument()
    expect(strip.getByText('₺37.000')).toBeInTheDocument()
    expect(strip.getByText('2 işte')).toBeInTheDocument()
  })

  it('keeps the queue working when the summary cannot be read', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': problem(500, 'Sunucu hatası.'), 'GET /admin/applications': { body: [late] } })
    renderWithQuery(<QueuePage />)

    expect(await screen.findByText('Mehmet Demir')).toBeInTheDocument()
    const strip = within(screen.getByLabelText('Başvuru özeti'))
    expect(strip.getAllByText('–')).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
