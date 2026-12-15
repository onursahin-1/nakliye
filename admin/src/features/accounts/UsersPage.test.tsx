import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { UserListItem } from '../../api/types'
import { setSession } from '../../auth/session'
import { bodyOf, DRIVER_ID, mockApi, problem, renderWithQuery, sampleSession, SHIPPER_ID } from '../../test/helpers'
import { usersPath } from './api'
import { UsersPage } from './UsersPage'

const driver: UserListItem = {
  id: DRIVER_ID,
  role: 'driver',
  status: 'suspended',
  phone: '+905413826117',
  fullName: 'Mehmet Demir',
  companyName: null,
  taxNumber: null,
  createdAt: '2026-10-25T11:00:00Z',
  note: 'Sahte belge şüphesi.',
  lastLoginAt: '2026-12-14T06:05:00Z',
  ratingAverage: 4.6,
  ratingCount: 12,
}

const shipper: UserListItem = {
  ...driver,
  id: SHIPPER_ID,
  role: 'shipper',
  status: 'active',
  fullName: 'Elif Arslan',
  companyName: 'Kuzey Lojistik Ltd. Şti.',
  taxNumber: '1234567890',
  note: null,
  lastLoginAt: null,
  ratingAverage: null,
  ratingCount: 0,
}

const list = (items: UserListItem[], total = items.length) => ({ body: { items, total, page: 1, pageSize: 50 } })

function requestedUrls(fetchMock: ReturnType<typeof mockApi>) {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input))).filter((url) => url.pathname === '/admin/users')
}

describe('UsersPage', () => {
  it('lists users with role, status and the reason for suspension', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/users': list([driver, shipper]) })
    renderWithQuery(<UsersPage />)

    const rows = await screen.findAllByRole('row')
    const first = within(rows[1])
    expect(first.getByText('Mehmet Demir')).toBeInTheDocument()
    expect(first.getByText('Askıda')).toBeInTheDocument()
    expect(first.getByText('Sahte belge şüphesi.')).toBeInTheDocument()
    expect(first.getByRole('link', { name: 'Aç' })).toHaveAttribute('href', `#/kullanici/${DRIVER_ID}`)
    expect(within(rows[2]).getByText('Yetkili: Elif Arslan · VKN 1234567890')).toBeInTheDocument()
  })

  it('shows rating and last sign-in from the server, with plain words when there is none', async () => {
    setSession(sampleSession())
    const admin: UserListItem = { ...shipper, id: 'a0000000-0000-0000-0000-000000000009', role: 'admin', companyName: null, lastLoginAt: '2026-12-13T21:30:00Z' }
    mockApi({ 'GET /admin/users': list([driver, shipper, admin]) })
    renderWithQuery(<UsersPage />)

    const rows = await screen.findAllByRole('row')
    expect(within(rows[0]).getByRole('columnheader', { name: 'Puan' })).toBeInTheDocument()
    expect(within(rows[0]).getByRole('columnheader', { name: 'Son giriş' })).toBeInTheDocument()
    const first = within(rows[1])
    expect(first.getByText('4,6')).toBeInTheDocument()
    expect(first.getByText('12 puan')).toBeInTheDocument()
    // 06:05 UTC = 09:05 Türkiye saati
    expect(first.getByText('14 Ara 09:05')).toBeInTheDocument()
    const second = within(rows[2])
    expect(second.getByText('Puan yok')).toBeInTheDocument()
    expect(second.getByText('Hiç giriş yapmadı')).toBeInTheDocument()
    // Yönetici puanlanmaz; 21:30 UTC Türkiye'de ertesi gün 00:30
    const third = within(rows[3])
    expect(third.queryByText('Puan yok')).not.toBeInTheDocument()
    expect(third.getByText('14 Ara 00:30')).toBeInTheDocument()
  })

  it('sends search text and filters to the server', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({ 'GET /admin/users': list([driver]) })
    renderWithQuery(<UsersPage />)
    await screen.findByText('Mehmet Demir')

    fireEvent.click(screen.getByRole('button', { name: 'Şoför' }))
    fireEvent.click(screen.getByRole('button', { name: 'Askıda' }))
    fireEvent.change(screen.getByPlaceholderText('Telefon, ad, firma ya da VKN'), { target: { value: '0541' } })

    await waitFor(() => {
      const last = requestedUrls(fetchMock).at(-1)!
      expect(Object.fromEntries(last.searchParams)).toEqual({ role: 'driver', status: 'suspended', q: '0541' })
    })
  })

  it('pages through long lists', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({ 'GET /admin/users': list([driver], 120) })
    renderWithQuery(<UsersPage />)

    expect(await screen.findByText('120 kullanıcı · sayfa 1 / 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Önceki' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }))

    await waitFor(() => expect(requestedUrls(fetchMock).at(-1)!.searchParams.get('page')).toBe('2'))
  })

  it('shows an empty result', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/users': list([]) })
    renderWithQuery(<UsersPage />)

    expect(await screen.findByText('Aramaya uyan kullanıcı yok.')).toBeInTheDocument()
  })

  it('adds an admin and explains when the number belongs to a driver', async () => {
    setSession(sampleSession())
    let calls = 0
    const fetchMock = mockApi({
      'GET /admin/users': list([driver]),
      'POST /admin/admins': () =>
        ++calls === 1
          ? problem(409, 'Bu numara şoför veya işveren olarak kayıtlı; yönetici yapılamaz.', 'conflict')
          : { body: { ...driver, role: 'admin', status: 'active' } },
    })
    renderWithQuery(<UsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Yönetici ekle' }))
    const dialog = screen.getByRole('dialog', { name: 'Yönetici ekle' })
    const phone = within(dialog).getByLabelText('Telefon numarası')
    expect(phone).toHaveFocus()

    fireEvent.change(phone, { target: { value: '533 207 48 61' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ekle' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('yönetici yapılamaz')
    expect(bodyOf(fetchMock, 'POST /admin/admins')).toEqual({ phone: '+905332074861' })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Ekle' }))
    expect(await within(dialog).findByText(/Eklendi/)).toBeInTheDocument()
  })

  it('closes the dialog with Escape', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/users': list([driver]) })
    renderWithQuery(<UsersPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Yönetici ekle' }))
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('usersPath', () => {
  it('builds the query string only from set filters', () => {
    expect(usersPath({ role: null, status: null, query: ' ', page: 1 })).toBe('/admin/users')
    expect(usersPath({ role: 'shipper', status: 'active', query: 'Kuzey', page: 2 })).toBe('/admin/users?role=shipper&status=active&q=Kuzey&page=2')
  })
})
