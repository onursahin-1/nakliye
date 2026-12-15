import { describe, expect, it } from 'vitest'

import { hrefFor, parseRoute, sectionOf } from '../../app/router'
import { DRIVER_ID, sampleDetail, sampleDocument } from '../../test/helpers'
import { decisionActions, emptyDecision, evaluate, expiryOf, isResubmission, toRequest } from './decisions'
import { daysUntil, formatDate, formatSize, formatWait, isLate, splitDateTime } from './format'
import { applicantName, pageLabel } from './texts'

const NOW = new Date('2026-10-26T09:00:00Z').getTime()
const license = sampleDocument()
const src = sampleDocument({ id: 'src', type: 'src', validUntil: null })

describe('decisions', () => {
  it('counts missing decisions and short reasons', () => {
    expect(evaluate([license, src], {})).toEqual({ left: 2, rejectCount: 0, missingNotes: [], ready: false })

    const rejected = decisionActions.choose(emptyDecision, 'reject')
    const outcome = evaluate([license, src], { driverLicense: decisionActions.choose(emptyDecision, 'approve'), src: rejected })
    expect(outcome).toEqual({ left: 0, rejectCount: 1, missingNotes: ['src'], ready: false })

    const withNote = decisionActions.setNote(rejected, '  Okunmuyor  ')
    expect(evaluate([src], { src: withNote }).ready).toBe(true)
    expect(toRequest([src], { src: withNote })).toEqual([{ type: 'src', approve: false, reason: 'Okunmuyor' }])
  })

  it('prefills the note from a preset reason; "Diğer" starts empty', () => {
    expect(decisionActions.pickReason(emptyDecision, 'expired').note).toBe('Belgenin geçerlilik süresi dolmuş. Güncel belgeni yükle.')
    expect(decisionActions.pickReason(emptyDecision, 'other')).toMatchObject({ reasonId: 'other', note: '' })
  })

  it('is not ready without pending documents', () => {
    expect(evaluate([], {}).ready).toBe(false)
  })

  it('warns about expiry', () => {
    expect(expiryOf(sampleDocument({ validUntil: null }), NOW)).toEqual({ expired: false, warning: null })
    expect(expiryOf(sampleDocument({ validUntil: '2026-10-25' }), NOW).expired).toBe(true)
    expect(expiryOf(sampleDocument({ validUntil: '2026-12-25' }), NOW).warning).toBe('Süresinin dolmasına 60 gün var.')
    expect(expiryOf(sampleDocument({ validUntil: '2028-01-01' }), NOW).warning).toBeNull()
  })

  it('detects a resubmission from decisions older than the submission', () => {
    const history = [{ type: 'src' as const, approved: false, reason: 'x', reviewedAt: '2026-10-20T10:00:00Z', adminPhone: '+905550000000' }]
    expect(isResubmission(sampleDetail({ submittedAt: '2026-10-21T10:00:00Z', history }))).toBe(true)
    expect(isResubmission(sampleDetail({ submittedAt: '2026-10-19T10:00:00Z', history }))).toBe(false)
    expect(isResubmission(sampleDetail({ submittedAt: null, history }))).toBe(false)
  })
})

describe('format', () => {
  it('formats wait times', () => {
    expect(formatWait(new Date(NOW - 10 * 60_000).toISOString(), NOW)).toBe('10 dk')
    expect(formatWait(new Date(NOW - 27 * 3_600_000).toISOString(), NOW)).toBe('27 sa')
    expect(formatWait(new Date(NOW - 4 * 86_400_000).toISOString(), NOW)).toBe('4 gün')
    expect(isLate(new Date(NOW - 23 * 3_600_000).toISOString(), NOW)).toBe(false)
    expect(isLate(new Date(NOW - 24 * 3_600_000).toISOString(), NOW)).toBe(true)
  })

  it('formats dates and sizes', () => {
    expect(formatDate('2031-08-12')).toBe('12.08.2031')
    expect(daysUntil('2026-10-27', NOW)).toBe(1)
    expect(formatSize(64_000)).toBe('63 KB')
    expect(formatSize(1_258_291)).toBe('1,2 MB')
  })
})

describe('texts and routes', () => {
  it('names applicants and pages', () => {
    expect(applicantName({ role: 'shipper', fullName: 'Elif', companyName: 'Kuzey Lojistik' })).toBe('Kuzey Lojistik')
    expect(applicantName({ role: 'driver', fullName: null })).toBe('Adı girilmemiş')
    expect(pageLabel('driverLicense', 1)).toBe('Arka yüz')
    expect(pageLabel('src', 1)).toBe('Sayfa 2')
  })

  it('parses and builds routes', () => {
    expect(parseRoute(`#/basvuru/${DRIVER_ID}`)).toEqual({ name: 'review', userId: DRIVER_ID })
    expect(parseRoute('#/basvuru/zararli')).toEqual({ name: 'queue' })
    expect(parseRoute('')).toEqual({ name: 'queue' })
    expect(hrefFor({ name: 'review', userId: DRIVER_ID })).toBe(`#/basvuru/${DRIVER_ID}`)
    expect(parseRoute('#/kullanicilar')).toEqual({ name: 'users' })
    expect(parseRoute(`#/kullanici/${DRIVER_ID}`)).toEqual({ name: 'user', userId: DRIVER_ID })
    expect(hrefFor({ name: 'user', userId: DRIVER_ID })).toBe(`#/kullanici/${DRIVER_ID}`)
    expect(hrefFor({ name: 'users' })).toBe('#/kullanicilar')
    expect(sectionOf({ name: 'user', userId: DRIVER_ID })).toBe('users')
    expect(sectionOf({ name: 'review', userId: DRIVER_ID })).toBe('applications')
  })
})

describe('splitDateTime', () => {
  it('splits day and clock in Turkey time', () => {
    expect(splitDateTime('2026-12-14T06:05:00Z')).toEqual(['14 Ara', '09:05'])
    expect(splitDateTime('2026-12-13T21:30:00Z')).toEqual(['14 Ara', '00:30'])
  })
})
