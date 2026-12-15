import { describe, expect, it } from 'vitest'

import type { Dispute } from './api'
import { canDecide, emptyForm, formError, parseAmount, payoutShare, sliderStep, sliderValue, splitOf } from './model'

const job = { freight: 18_500, driverPayout: 17_945 }

const dispute = (overrides: Partial<Dispute> = {}): Dispute => ({
  reason: 'missingOrDamaged',
  description: 'İki palet hasarlı geldi.',
  openedBy: 'shipper',
  openedAt: '2026-11-12T10:00:00Z',
  responseDueAt: '2026-11-14T10:00:00Z',
  responded: false,
  status: 'open',
  decision: null,
  driverAmount: null,
  shipperRefund: null,
  decidedAt: null,
  ...overrides,
})

describe('UC-14 karar modeli', () => {
  it('reads Turkish and plain amounts', () => {
    expect(parseAmount('10.000,50')).toBe(10_000.5)
    expect(parseAmount('10000.5')).toBe(10_000.5)
    expect(parseAmount('1.234.567')).toBe(1_234_567)
    expect(parseAmount('10,005')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })

  it('splits the money the same way as the server (R3)', () => {
    expect(splitOf('fullPaymentToDriver', null, job)).toEqual({ driver: 17_945, shipper: 0 })
    expect(splitOf('partialPayment', 10_000, job)).toEqual({ driver: 10_000, shipper: 7_945 })
    expect(splitOf('refundToShipper', null, job)).toEqual({ driver: 0, shipper: 18_500 })
  })

  it('checks the partial amount at its boundaries', () => {
    const partial = { decision: 'partialPayment' as const, reason: 'Kanıtlar incelendi.' }

    expect(formError({ ...partial, amount: '0' }, job.driverPayout)).not.toBeNull()
    expect(formError({ ...partial, amount: '17945' }, job.driverPayout)).not.toBeNull()
    expect(formError({ ...partial, amount: '17944,99' }, job.driverPayout)).toBeNull()
    expect(formError({ ...partial, amount: '0,01' }, job.driverPayout)).toBeNull()
  })

  it('asks for a decision and a reason of 10 to 400 characters', () => {
    expect(formError(emptyForm, job.driverPayout)).toBe('Bir karar seç.')
    expect(formError({ decision: 'refundToShipper', amount: '', reason: 'kısa' }, job.driverPayout)).toBe('Gerekçe 10 ile 400 karakter arasında olmalı.')
    expect(formError({ decision: 'refundToShipper', amount: '', reason: 'a'.repeat(400) }, job.driverPayout)).toBeNull()
    expect(formError({ decision: 'refundToShipper', amount: '', reason: 'a'.repeat(401) }, job.driverPayout)).not.toBeNull()
  })

  it('allows a decision after the answer or after 48 hours (4a)', () => {
    const due = new Date('2026-11-14T10:00:00Z').getTime()

    expect(canDecide(dispute(), due - 60_000)).toBe(false)
    expect(canDecide(dispute(), due)).toBe(true)
    expect(canDecide(dispute({ responded: true }), due - 60_000)).toBe(true)
    expect(canDecide(dispute({ status: 'resolved', responded: true }), due)).toBe(false)
  })

  it('keeps the slider between 0 and the driver payout', () => {
    expect(sliderValue('', 17_945)).toBe(0)
    expect(sliderValue('abc', 17_945)).toBe(0)
    expect(sliderValue('10.000,50', 17_945)).toBe(10_000.5)
    expect(sliderValue('99.999', 17_945)).toBe(17_945)
  })

  it('moves the slider in whole lira unless the payout is small', () => {
    expect(sliderStep(17_945)).toBe(1)
    expect(sliderStep(100)).toBe(1)
    expect(sliderStep(80)).toBe(0.01)
  })

  it('shows the share of the driver payout', () => {
    expect(payoutShare(8_972.5, 17_945)).toBe('%50')
    expect(payoutShare(0, 17_945)).toBe('%0')
    expect(payoutShare(0, 0)).toBe('%0')
  })
})
