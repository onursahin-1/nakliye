import { describe, expect, it } from 'vitest'

import { lastLoginText, ratingText } from './texts'

describe('hesap metinleri (PR #62 alanları)', () => {
  it('formats the rating with one Turkish decimal and the count', () => {
    expect(ratingText(4.6, 12)).toEqual({ value: '4,6', count: '12 puan' })
    expect(ratingText(5, 1)).toEqual({ value: '5,0', count: '1 puan' })
  })

  it('has no rating text without ratings', () => {
    expect(ratingText(null, 0)).toBeNull()
    expect(ratingText(4.2, 0)).toBeNull()
  })

  it('shows last sign-in in Turkey time, or says there was none', () => {
    expect(lastLoginText('2026-12-14T06:05:00Z')).toBe('14 Ara 09:05')
    expect(lastLoginText(null)).toBe('Hiç giriş yapmadı')
  })
})
