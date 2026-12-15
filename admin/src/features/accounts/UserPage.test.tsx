import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { UserDetail } from '../../api/types'
import { setSession } from '../../auth/session'
import { bodyOf, DRIVER_ID, mockApi, problem, renderWithQuery, sampleSession, type MockResponse } from '../../test/helpers'
import { UserPage } from './UserPage'

const ADMIN_ID = sampleSession().user.id

function detail(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: DRIVER_ID,
    role: 'driver',
    status: 'active',
    phone: '+905326150944',
    fullName: 'Ahmet Yılmaz',
    createdAt: '2026-10-20T07:12:00Z',
    suspensionReason: null,
    companyName: null,
    taxNumber: null,
    vehicles: [{ plate: '34ABC1234', trailerType: 'curtainsider', capacityTons: 26 }],
    documents: [
      { type: 'driverLicense', status: 'approved', validUntil: '2031-08-12' },
      { type: 'src', status: 'approved', validUntil: null },
    ],
    history: [
      { at: '2026-10-22T08:20:00Z', kind: 'documentApproved', documentType: 'src', reason: null, actorPhone: '+905550000000' },
      { at: '2026-10-20T07:12:00Z', kind: 'registered', documentType: null, reason: null, actorPhone: null },
    ],
    canSuspend: true,
    canDelete: true,
    blockReason: null,
    lastLoginAt: '2026-12-14T06:05:00Z',
    heldInEscrow: 17_945,
    ratingAverage: 4.6,
    ratingCount: 12,
    ...overrides,
  }
}

type Handler = MockResponse | (() => MockResponse)

function open(body: UserDetail, extra: Record<string, Handler> = {}) {
  setSession(sampleSession())
  const fetchMock = mockApi({
    [`GET /admin/users/${body.id}`]: { body },
    [`GET /admin/users/${body.id}/ratings`]: { body: [] },
    'GET /admin/users': { body: { items: [], total: 0, page: 1, pageSize: 50 } },
    ...extra,
  })
  renderWithQuery(<UserPage userId={body.id} adminId={ADMIN_ID} />)
  return fetchMock
}

describe('UserPage', () => {
  it('shows account facts and history', async () => {
    open(detail())

    expect(await screen.findByRole('heading', { name: 'Ahmet Yılmaz' })).toBeInTheDocument()
    expect(screen.getByText('+90 532 615 09 44')).toBeInTheDocument()
    expect(screen.getByText('34ABC1234 · Tenteli dorse · 26 t')).toBeInTheDocument()
    expect(screen.getByText(/Sürücü belgesi \(onaylı, 12\.08\.2031'e kadar\)/)).toBeInTheDocument()
    expect(screen.getByText(/SRC belgesi onaylandı \(\+90 555 \*\*\* \*\* 00\)/)).toBeInTheDocument()
  })

  it('shows last sign-in, money in escrow and rating from the server', async () => {
    open(detail())

    const strip = within(await screen.findByLabelText('Hesap özeti'))
    expect(strip.getByText('Son giriş')).toBeInTheDocument()
    expect(strip.getByText('14 Ara')).toBeInTheDocument()
    expect(strip.getByText('09:05')).toBeInTheDocument()
    expect(strip.getByText('₺17.945')).toBeInTheDocument()
    expect(strip.getByText('2 / 2')).toBeInTheDocument()
    expect(screen.getByText('14 Ara 09:05')).toBeInTheDocument()
    expect(screen.getByText('4,6 / 5 · 12 puan')).toBeInTheDocument()
  })

  it('says so when the user never signed in, has no rating and nothing in escrow', async () => {
    open(detail({ lastLoginAt: null, heldInEscrow: 0, ratingAverage: null, ratingCount: 0 }))

    const strip = within(await screen.findByLabelText('Hesap özeti'))
    expect(strip.getByText('Yok')).toBeInTheDocument()
    expect(strip.getByText('hiç giriş yapmadı')).toBeInTheDocument()
    expect(strip.getByText('₺0')).toBeInTheDocument()
    expect(screen.getByText('Hiç giriş yapmadı')).toBeInTheDocument()
    expect(screen.getByText('Henüz puan almadı')).toBeInTheDocument()
  })

  it('shows registration instead of escrow and rating for an admin', async () => {
    open(detail({ id: ADMIN_ID, role: 'admin', vehicles: [], documents: [], heldInEscrow: 0, ratingAverage: null, ratingCount: 0 }))

    const strip = within(await screen.findByLabelText('Hesap özeti'))
    expect(strip.getByText('Kayıt')).toBeInTheDocument()
    expect(strip.queryByText('Emanette')).not.toBeInTheDocument()
    expect(screen.queryByText('Puan')).not.toBeInTheDocument()
  })

  it('suspends with a required reason', async () => {
    // Sunucu gibi: askıya alındıktan sonra hesap yeniden okunduğunda da askıda görünür.
    let current = detail()
    const suspended = detail({ status: 'suspended', suspensionReason: 'Sahte belge şüphesi.' })
    const fetchMock = open(current, {
      [`GET /admin/users/${DRIVER_ID}`]: () => ({ body: current }),
      [`POST /admin/users/${DRIVER_ID}/suspend`]: () => {
        current = suspended
        return { body: suspended }
      },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Hesabı askıya al' }))
    const dialog = screen.getByRole('dialog')
    const send = within(dialog).getByRole('button', { name: 'Askıya al' })
    expect(send).toBeDisabled()

    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Sahte belge şüphesi.' } })
    fireEvent.click(send)

    expect(await screen.findByText('Hesap askıda; kullanıcı giriş yapamıyor.')).toBeInTheDocument()
    expect(screen.getByText('Gerekçe: Sahte belge şüphesi.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(bodyOf(fetchMock, `POST /admin/users/${DRIVER_ID}/suspend`)).toEqual({ reason: 'Sahte belge şüphesi.' })
    expect(screen.getByRole('button', { name: 'Askıdan çıkar' })).toBeInTheDocument()
  })

  it('reactivates a suspended account', async () => {
    let current = detail({ status: 'suspended', suspensionReason: 'Sahte belge şüphesi.' })
    open(current, {
      [`GET /admin/users/${DRIVER_ID}`]: () => ({ body: current }),
      [`POST /admin/users/${DRIVER_ID}/reactivate`]: () => {
        current = detail()
        return { body: current }
      },
    })

    fireEvent.click(await screen.findByRole('button', { name: 'Askıdan çıkar' }))

    expect(await screen.findByRole('button', { name: 'Hesabı askıya al' })).toBeInTheDocument()
  })

  it('deletes only after the reason and the last four digits are given', async () => {
    window.location.hash = `#/kullanici/${DRIVER_ID}`
    const fetchMock = open(detail(), { [`POST /admin/users/${DRIVER_ID}/delete`]: { status: 204 } })
    fireEvent.click(await screen.findByRole('button', { name: 'Hesabı sil' }))
    const dialog = screen.getByRole('dialog', { name: 'Hesap kalıcı olarak silinsin mi?' })
    const confirm = within(dialog).getByRole('button', { name: 'Kalıcı olarak sil' })

    fireEvent.change(within(dialog).getByLabelText('Gerekçe'), { target: { value: 'KVKK silme talebi.' } })
    fireEvent.change(within(dialog).getByLabelText(/son 4 hanesini/), { target: { value: '1234' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/son 4 hanesini/), { target: { value: '0944' } })
    fireEvent.click(confirm)

    await waitFor(() => expect(window.location.hash).toBe('#/kullanicilar'))
    expect(bodyOf(fetchMock, `POST /admin/users/${DRIVER_ID}/delete`)).toEqual({ reason: 'KVKK silme talebi.' })
  })

  it('explains why an action is not possible', async () => {
    open(detail({ id: ADMIN_ID, role: 'admin', canSuspend: false, canDelete: false, blockReason: 'Kendi hesabını askıya alamaz ve silemezsin.' }))

    expect(await screen.findByText('Sen')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hesabı askıya al' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hesabı sil' })).toBeDisabled()
    expect(screen.getByText('Kendi hesabını askıya alamaz ve silemezsin.')).toBeInTheDocument()
  })

  it('shows the server error when deletion is refused', async () => {
    open(detail(), {
      [`POST /admin/users/${DRIVER_ID}/delete`]: problem(409, 'Devam eden işi olan hesap silinemez.', 'conflict'),
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Hesabı sil' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Gerekçe'), { target: { value: 'KVKK silme talebi.' } })
    fireEvent.change(within(dialog).getByLabelText(/son 4 hanesini/), { target: { value: '0944' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kalıcı olarak sil' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Devam eden işi olan hesap silinemez.')
  })

  it('shows not found for a deleted account', async () => {
    setSession(sampleSession())
    mockApi({ [`GET /admin/users/${DRIVER_ID}`]: problem(404, 'Kullanıcı bulunamadı.', 'not_found') })
    renderWithQuery(<UserPage userId={DRIVER_ID} adminId={ADMIN_ID} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Kullanıcı bulunamadı.')
  })

  it('UC-06 5a: hides an offensive comment and can publish it again', async () => {
    const rating = {
      id: 'rating-1',
      jobId: 'job-1',
      raterName: 'Kuzey Lojistik Ltd. Şti.',
      overall: 1,
      timeliness: 1,
      communication: 1,
      reliability: 1,
      comment: 'Uygunsuz yorum',
      commentHidden: false,
      createdAt: '2026-11-20T09:00:00Z',
    }
    const fetchMock = open(detail(), {
      [`GET /admin/users/${DRIVER_ID}/ratings`]: { body: [rating] },
      'POST /admin/ratings/rating-1/hide-comment': { body: { ...rating, commentHidden: true } },
      'POST /admin/ratings/rating-1/show-comment': { body: rating },
    })

    const section = within(await screen.findByRole('region', { name: 'Aldığı puanlar ve yorumlar' }))
    expect(await section.findByLabelText('Kuzey Lojistik Ltd. Şti.: 1 yıldız')).toBeInTheDocument()
    fireEvent.click(section.getByRole('button', { name: 'Yorumu gizle' }))

    expect(await section.findByText('Gizlendi')).toBeInTheDocument()
    fireEvent.click(section.getByRole('button', { name: 'Yorumu yeniden yayınla' }))
    await waitFor(() => expect(section.queryByText('Gizlendi')).not.toBeInTheDocument())
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(2)
  })

  it('says when the user has no ratings yet', async () => {
    open(detail())

    expect(await screen.findByText('Henüz puan almamış.')).toBeInTheDocument()
  })
})
