import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { setSession } from '../../auth/session'
import { bodyOf, mockApi, problem, renderWithQuery, sampleSession } from '../../test/helpers'
import type { Dispute, DisputedJob, DisputeQueueItem } from './api'
import { DisputePage } from './DisputePage'
import { DisputesPage } from './DisputesPage'

const JOB_ID = 'b0000000-0000-0000-0000-000000000001'
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString()

function queueItem(overrides: Partial<DisputeQueueItem> = {}): DisputeQueueItem {
  return {
    jobId: JOB_ID,
    pickupProvince: 'Bursa',
    deliveryProvince: 'Ankara',
    freight: 18_500,
    shipperName: 'Kuzey Lojistik Ltd. Şti.',
    driverName: 'Mehmet Demir',
    reason: 'missingOrDamaged',
    openedBy: 'shipper',
    openedAt: hoursAgo(5),
    responseDueAt: inHours(43),
    responded: true,
    canDecide: true,
    ...overrides,
  }
}

function dispute(overrides: Partial<Dispute> = {}): Dispute {
  return {
    reason: 'missingOrDamaged',
    description: 'İki palet hasarlı geldi.',
    openedBy: 'shipper',
    openedAt: hoursAgo(5),
    responseDueAt: inHours(43),
    responded: true,
    status: 'open',
    decision: null,
    driverAmount: null,
    shipperRefund: null,
    decidedAt: null,
    ...overrides,
  }
}

function job(overrides: Partial<DisputedJob> = {}): DisputedJob {
  return {
    id: JOB_ID,
    status: 'disputed',
    pickup: { province: 'Bursa', district: 'Nilüfer', address: 'Nilüfer OSB', from: hoursAgo(30), to: hoursAgo(27) },
    delivery: { province: 'Ankara', district: 'Sincan', address: 'Sincan OSB', from: hoursAgo(10), to: hoursAgo(6) },
    freight: 18_500,
    platformFee: 555,
    driverPayout: 17_945,
    shipper: { id: 's', name: 'Kuzey Lojistik Ltd. Şti.', contactName: 'Elif Arslan', phone: '+905329998877' },
    driver: { id: 'd', name: 'Mehmet Demir', contactName: null, phone: '+905321112233' },
    vehicle: { plate: '16 MK 482' },
    events: [
      { id: 'e1', status: 'disputed', at: hoursAgo(5), actor: 'shipper', hasPhoto: false, note: 'İtiraz açıldı.' },
      { id: 'e2', status: 'disputed', at: hoursAgo(2), actor: 'driver', hasPhoto: true, note: 'Paletler sağlam yüklendi.' },
    ],
    dispute: dispute(),
    ...overrides,
  }
}

describe('UC-14 itiraz kuyruğu', () => {
  it('lists disputes with their answer state and a review link', async () => {
    setSession(sampleSession())
    mockApi({
      'GET /admin/disputes': { body: [queueItem(), queueItem({ jobId: 'b0000000-0000-0000-0000-000000000002', responded: false, canDecide: false })] },
    })
    renderWithQuery(<DisputesPage />)

    const rows = await screen.findAllByRole('row')
    const first = within(rows[1])
    expect(first.getByText('Bursa → Ankara')).toBeInTheDocument()
    expect(first.getByText('Yanıt geldi')).toBeInTheDocument()
    expect(first.getByText('İşveren açtı')).toBeInTheDocument()
    expect(first.getByRole('link', { name: /İncele/ })).toHaveAttribute('href', `#/itiraz/${JOB_ID}`)
    expect(within(rows[2]).getByText(/Yanıt bekleniyor/)).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/disputes': { body: [] } })
    renderWithQuery(<DisputesPage />)

    expect(await screen.findByText('Bekleyen itiraz yok')).toBeInTheDocument()
  })
})

describe('UC-14 itiraz kararı', () => {
  it('applies a partial payment after confirmation', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({
      [`GET /admin/disputes/${JOB_ID}`]: { body: job() },
      [`POST /admin/disputes/${JOB_ID}/decision`]: {
        body: job({ status: 'completed', dispute: dispute({ status: 'resolved', decision: 'partialPayment', driverAmount: 10_000, shipperRefund: 7_945 }) }),
      },
      'GET /admin/disputes': { body: [] },
    })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Kısmi ödeme' }))
    fireEvent.change(screen.getByLabelText(/Şoföre geçecek tutar/), { target: { value: '10.000' } })
    fireEvent.change(screen.getByLabelText(/Gerekçe/), { target: { value: 'İki palet hasarlı; şoför payının bir kısmı iade.' } })
    expect(screen.getByText(/Şoföre ₺10\.000 · işverene iade ₺7\.945/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kararı uygula' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, uygula' }))

    expect(await screen.findByText(/Kısmi ödeme · şoföre ₺10\.000, işverene ₺7\.945/)).toBeInTheDocument()
    expect(bodyOf(fetchMock, `POST /admin/disputes/${JOB_ID}/decision`)).toEqual({
      decision: 'partialPayment',
      driverAmount: 10_000,
      reason: 'İki palet hasarlı; şoför payının bir kısmı iade.',
    })
  })

  it('partial payment slider is capped by the driver payout and fills the amount', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({
      [`GET /admin/disputes/${JOB_ID}`]: { body: job() },
      [`POST /admin/disputes/${JOB_ID}/decision`]: {
        body: job({ status: 'completed', dispute: dispute({ status: 'resolved', decision: 'partialPayment', driverAmount: 8_972, shipperRefund: 8_973 }) }),
      },
      'GET /admin/disputes': { body: [] },
    })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Kısmi ödeme' }))
    const slider = screen.getByRole('slider', { name: 'Kısmi ödeme kaydırıcısı' })
    expect(slider).toHaveAttribute('min', '0')
    expect(slider).toHaveAttribute('max', '17945')
    expect(slider).toHaveValue('0')

    fireEvent.change(slider, { target: { value: '8972' } })
    expect(screen.getByLabelText(/Şoföre geçecek tutar/)).toHaveValue('8972')
    expect(slider).toHaveAttribute('aria-valuetext', '₺8.972')
    expect(screen.getByText('%50')).toBeInTheDocument()
    expect(screen.getByText(/Şoföre ₺8\.972 · işverene iade ₺8\.973/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Gerekçe/), { target: { value: 'Hasar yarı yarıya paylaştırıldı.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kararı uygula' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, uygula' }))

    await screen.findByText(/Kısmi ödeme · şoföre ₺8\.972/)
    expect(bodyOf(fetchMock, `POST /admin/disputes/${JOB_ID}/decision`)).toEqual({
      decision: 'partialPayment',
      driverAmount: 8_972,
      reason: 'Hasar yarı yarıya paylaştırıldı.',
    })
  })

  it('typed amount moves the slider; the whole payout is refused like on the server', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({ [`GET /admin/disputes/${JOB_ID}`]: { body: job() } })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Kısmi ödeme' }))
    fireEvent.change(screen.getByLabelText(/Şoföre geçecek tutar/), { target: { value: '99.999' } })
    expect(screen.getByRole('slider', { name: 'Kısmi ödeme kaydırıcısı' })).toHaveValue('17945')

    fireEvent.change(screen.getByRole('slider', { name: 'Kısmi ödeme kaydırıcısı' }), { target: { value: '17945' } })
    fireEvent.change(screen.getByLabelText(/Gerekçe/), { target: { value: 'Şoför payının tamamı kısmi olamaz.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kararı uygula' }))

    expect(screen.getByText('Şoföre geçecek tutar 0 ile şoför payı arasında olmalı.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(bodyOf(fetchMock, `POST /admin/disputes/${JOB_ID}/decision`)).toBeUndefined()
  })

  it('does not send without a reason', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({ [`GET /admin/disputes/${JOB_ID}`]: { body: job() } })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    fireEvent.click(await screen.findByRole('button', { name: 'İşverene iade' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kararı uygula' }))

    expect(screen.getByText('Gerekçe 10 ile 400 karakter arasında olmalı.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('waits for the answer or the 48-hour limit (4a)', async () => {
    setSession(sampleSession())
    mockApi({ [`GET /admin/disputes/${JOB_ID}`]: { body: job({ dispute: dispute({ responded: false }) }) } })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    expect(await screen.findByText(/Karşı tarafın yanıtı bekleniyor/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kararı uygula' })).not.toBeInTheDocument()
  })

  it('shows the server message when the decision is refused', async () => {
    setSession(sampleSession())
    mockApi({
      [`GET /admin/disputes/${JOB_ID}`]: { body: job() },
      [`POST /admin/disputes/${JOB_ID}/decision`]: problem(409, 'İtiraz zaten sonuçlandı.'),
      'GET /admin/disputes': { body: [] },
    })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Tamamı şoföre' }))
    fireEvent.change(screen.getByLabelText(/Gerekçe/), { target: { value: 'Kanıtlar teslimin tam olduğunu gösteriyor.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kararı uygula' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Evet, uygula' }))

    expect(await screen.findByText('İtiraz zaten sonuçlandı.')).toBeInTheDocument()
  })

  it('shows the parties\' conversation as evidence (step 5)', async () => {
    setSession(sampleSession())
    mockApi({
      [`GET /admin/disputes/${JOB_ID}`]: { body: job() },
      [`GET /admin/disputes/${JOB_ID}/messages`]: {
        body: {
          jobId: JOB_ID,
          readOnly: true,
          messages: [{ id: 'm1', mine: false, sender: 'driver', body: 'Paletler yüklerken sağlamdı.', hasPhoto: true, sentAt: hoursAgo(20), readAt: null }],
        },
      },
    })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    const section = await screen.findByRole('region', { name: 'Yazışma' })
    expect(await within(section).findByText('Paletler yüklerken sağlamdı.')).toBeInTheDocument()
    expect(within(section).getByText('Şoför')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Fotoğrafı göster' })).toBeInTheDocument()
  })
  it('names what happened at each history step, so the admin can tell loading from delivery evidence', async () => {
    setSession(sampleSession())
    mockApi({
      [`GET /admin/disputes/${JOB_ID}`]: {
        body: job({
          events: [
            { id: 'e1', status: 'loaded', at: hoursAgo(30), actor: 'driver', hasPhoto: true, note: null },
            { id: 'e2', status: 'delivered', at: hoursAgo(10), actor: 'driver', hasPhoto: true, note: null },
            { id: 'e3', status: 'disputed', at: hoursAgo(5), actor: 'shipper', hasPhoto: false, note: null },
          ],
        }),
      },
      [`GET /admin/disputes/${JOB_ID}/messages`]: { body: { jobId: JOB_ID, readOnly: true, messages: [] } },
    })
    renderWithQuery(<DisputePage jobId={JOB_ID} />)

    const section = await screen.findByRole('region', { name: 'Durum geçmişi' })
    const steps = within(section).getAllByRole('listitem')
    expect(steps[0]).toHaveTextContent('Yüklendi')
    expect(steps[1]).toHaveTextContent('Teslim edildi')
    expect(steps[2]).toHaveTextContent('İtiraz açıldı')
    expect(within(steps[0]).getByRole('button', { name: 'Yükleme fotoğrafını göster' })).toBeInTheDocument()
    expect(within(steps[1]).getByRole('button', { name: 'Teslim fotoğrafını göster' })).toBeInTheDocument()
  })
})
