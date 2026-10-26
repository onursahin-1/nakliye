import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { bodyOf, mockApi, problem, renderWithQuery, sampleSession } from '../test/helpers'
import { formatPhone, maskPhone, toE164 } from './authApi'
import { LoginPage } from './LoginPage'
import { getSession } from './session'

const otp = { body: { expiresAt: '2026-10-26T10:05:00Z', resendAvailableAt: '2026-10-26T10:01:00Z', devCode: '482913' } }

async function sendCode(input = '532 418 27 90') {
  fireEvent.change(screen.getByLabelText('Telefon numarası'), { target: { value: input } })
  fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }))
  return screen.findByLabelText('Doğrulama kodu')
}

describe('LoginPage', () => {
  it('signs an admin in with the SMS code', async () => {
    const fetchMock = mockApi({ 'POST /auth/otp': otp, 'POST /admin/auth/otp/verify': { body: sampleSession() } })
    renderWithQuery(<LoginPage />)

    const code = await sendCode('0532 418 27 90')
    expect(bodyOf(fetchMock, 'POST /auth/otp')).toEqual({ phone: '+905324182790' })
    expect(screen.getByText('Geliştirme ortamı: kod 482913')).toBeInTheDocument()

    fireEvent.change(code, { target: { value: '482913' } })
    fireEvent.click(screen.getByRole('button', { name: 'Giriş yap' }))

    await waitFor(() => expect(getSession()?.accessToken).toBe('access-1'))
    expect(bodyOf(fetchMock, 'POST /admin/auth/otp/verify')).toEqual({ phone: '+905324182790', code: '482913' })
  })

  it('explains when the number has no panel access', async () => {
    mockApi({
      'POST /auth/otp': otp,
      'POST /admin/auth/otp/verify': problem(403, 'Bu numaranın yönetim paneline erişimi yok.', 'forbidden'),
    })
    renderWithQuery(<LoginPage />)

    fireEvent.change(await sendCode(), { target: { value: '111111' } })
    fireEvent.click(screen.getByRole('button', { name: 'Giriş yap' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu numaranın yönetim paneline erişimi yok.')
    expect(getSession()).toBeNull()
  })

  it('rejects a number that is not a Turkish mobile without calling the API', () => {
    const fetchMock = mockApi({})
    renderWithQuery(<LoginPage />)

    fireEvent.change(screen.getByLabelText('Telefon numarası'), { target: { value: '212 123 45 67' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }))

    expect(screen.getByRole('alert')).toHaveTextContent('5 ile başlayan 10 hane')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the cooldown message from the server', async () => {
    mockApi({ 'POST /auth/otp': problem(429, 'Yeni kod istemek için biraz bekle.', 'too_many_requests') })
    renderWithQuery(<LoginPage />)

    fireEvent.change(screen.getByLabelText('Telefon numarası'), { target: { value: '5324182790' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Yeni kod istemek için biraz bekle.')
  })

  it('lets the admin go back and change the number', async () => {
    mockApi({ 'POST /auth/otp': otp })
    renderWithQuery(<LoginPage />)

    await sendCode()
    fireEvent.click(screen.getByRole('button', { name: 'Numarayı değiştir' }))

    expect(screen.getByLabelText('Telefon numarası')).toBeInTheDocument()
  })
})

describe('phone helpers', () => {
  it.each([
    ['532 418 27 90', '+905324182790'],
    ['0532 418 27 90', '+905324182790'],
    ['+90 532 418 27 90', '+905324182790'],
    ['212 123 45 67', null],
    ['532 418', null],
  ])('%s → %s', (input, expected) => {
    expect(toE164(input)).toBe(expected)
  })

  it('formats and masks numbers', () => {
    expect(formatPhone('+905324182790')).toBe('+90 532 418 27 90')
    expect(maskPhone('+905324182790')).toBe('+90 532 *** ** 90')
    expect(maskPhone('beklenmeyen')).toBe('beklenmeyen')
  })
})
