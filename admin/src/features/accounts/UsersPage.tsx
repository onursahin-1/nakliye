import { useDeferredValue, useState, type FormEvent } from 'react'

import { ApiError } from '../../api/client'
import type { UserListItem, UserRole, UserStatus } from '../../api/types'
import { hrefFor } from '../../app/router'
import { maskPhone, toE164 } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { Modal } from '../../ui/Modal'
import { initials } from '../../ui/initials'
import { PageHero } from '../../ui/PageHero'
import { formatDateTime } from '../review/format'
import { ROLE_LABELS } from '../review/texts'
import { useAddAdmin, useUsers, type UserFilters } from './api'
import { lastLoginText, ratingText, STATUS_LABELS, STATUS_TONES } from './texts'

const ROLES: [UserRole | null, string][] = [
  [null, 'Tüm roller'],
  ['driver', 'Şoför'],
  ['shipper', 'İşveren'],
  ['admin', 'Yönetici'],
]

const STATUSES: [UserStatus | null, string][] = [
  [null, 'Tüm durumlar'],
  ['active', 'Aktif'],
  ['pendingApproval', 'Onay bekliyor'],
  ['rejected', 'Reddedildi'],
  ['suspended', 'Askıda'],
]

const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback)

/** Hesap yönetimi: kullanıcıları ara, filtrele, hesabına git; yönetici ekle. */
export function UsersPage() {
  const [filters, setFilters] = useState<UserFilters>({ role: null, status: null, query: '', page: 1 })
  const [adding, setAdding] = useState(false)
  const deferredQuery = useDeferredValue(filters.query)
  const users = useUsers({ ...filters, query: deferredQuery })
  const update = (patch: Partial<UserFilters>) => setFilters((current) => ({ ...current, page: 1, ...patch }))

  return (
    <div className="page">
      <PageHero
        kicker="Hesabı askıya almak, açmak ya da silmek için kullanıcıyı aç."
        title="Kullanıcılar"
        actions={
          <button type="button" className="button-primary button-compact" onClick={() => setAdding(true)}>
            Yönetici ekle
          </button>
        }
      >
      <div className="toolbar">
        <label className="search">
          <span className="visually-hidden">Ara</span>
          <input
            type="search"
            placeholder="Telefon, ad, firma ya da VKN"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
        <ChipGroup label="Rol" options={ROLES} value={filters.role} onPick={(role) => update({ role })} />
        <ChipGroup label="Durum" options={STATUSES} value={filters.status} onPick={(status) => update({ status })} />
      </div>
      </PageHero>

      <UsersBody state={users} page={filters.page} onPage={(page) => setFilters((current) => ({ ...current, page }))} />
      {adding ? <AddAdminDialog onClose={() => setAdding(false)} /> : null}
    </div>
  )
}

type ChipProps<T> = { label: string; options: [T | null, string][]; value: T | null; onPick: (value: T | null) => void }

function ChipGroup<T extends string>({ label, options, value, onPick }: ChipProps<T>) {
  return (
    <div role="group" aria-label={label} className="chips">
      {options.map(([option, text]) => (
        <button key={text} type="button" className="chip chip-small" aria-pressed={value === option} onClick={() => onPick(option)}>
          {text}
        </button>
      ))}
    </div>
  )
}

type BodyProps = { state: ReturnType<typeof useUsers>; page: number; onPage: (page: number) => void }

function UsersBody({ state, page, onPage }: BodyProps) {
  if (state.isPending) return <p className="lead">Kullanıcılar yükleniyor…</p>
  if (state.isError) return <ErrorNote>{errorText(state.error, 'Kullanıcılar yüklenemedi.')}</ErrorNote>
  const { items, total, pageSize } = state.data
  if (items.length === 0) return <p className="empty-line">Aramaya uyan kullanıcı yok.</p>
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <>
      <div className="table-box">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Kullanıcı</th>
              <th scope="col">Rol</th>
              <th scope="col">Durum</th>
              <th scope="col">Puan</th>
              <th scope="col">Son giriş</th>
              <th scope="col">Kayıt</th>
              <th scope="col">
                <span className="visually-hidden">İşlem</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((user) => (
              <UserRow key={user.id} user={user} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span className="muted">
          {total} kullanıcı · sayfa {page} / {pages}
        </span>
        <button type="button" className="button-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Önceki
        </button>
        <button type="button" className="button-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Sonraki
        </button>
      </div>
    </>
  )
}

function displayName(user: UserListItem): string {
  if (user.role === 'shipper' && user.companyName) return user.companyName
  if (user.role === 'admin') return 'Yönetici'
  return user.fullName ?? 'Adı girilmemiş'
}

function subtitle(user: UserListItem): string {
  if (user.role === 'shipper' && user.companyName) return `Yetkili: ${user.fullName ?? '-'} · VKN ${user.taxNumber ?? '-'}`
  return maskPhone(user.phone)
}

function UserRow({ user }: { user: UserListItem }) {
  return (
    <tr>
      <td>
        <div className="person">
          <span className="avatar avatar-light" aria-hidden="true">
            {initials(displayName(user))}
          </span>
          <div className="cell-stack">
            <strong>{displayName(user)}</strong>
            <span className="muted">{subtitle(user)}</span>
          </div>
        </div>
      </td>
      <td>
        <span className={`pill pill-${user.role}`}>{ROLE_LABELS[user.role]}</span>
      </td>
      <td>
        <div className="cell-stack">
          <span className={`pill pill-${STATUS_TONES[user.status]}`}>{STATUS_LABELS[user.status]}</span>
          {user.note ? <span className="muted small">{user.note}</span> : null}
        </div>
      </td>
      <td>
        <RatingCell user={user} />
      </td>
      <td className={user.lastLoginAt ? 'secondary' : 'muted'}>{lastLoginText(user.lastLoginAt)}</td>
      <td className="secondary">{formatDateTime(user.createdAt)}</td>
      <td className="cell-action">
        <a className="button-secondary" href={hrefFor({ name: 'user', userId: user.id })}>
          Aç
        </a>
      </td>
    </tr>
  )
}

/** UC-06 genel puan ortalaması; yöneticiler puanlanmaz. */
function RatingCell({ user }: { user: UserListItem }) {
  if (user.role === 'admin') return <span className="muted">–</span>
  const rating = ratingText(user.ratingAverage, user.ratingCount)
  if (!rating) return <span className="muted">Puan yok</span>
  return (
    <div className="cell-stack">
      <strong>
        <span aria-hidden="true">★ </span>
        {rating.value}
      </strong>
      <span className="muted small">{rating.count}</span>
    </div>
  )
}

function AddAdminDialog({ onClose }: { onClose: () => void }) {
  const [input, setInput] = useState('')
  const [invalid, setInvalid] = useState(false)
  const add = useAddAdmin()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const phone = toE164(input)
    setInvalid(phone === null)
    if (phone) add.mutate(phone)
  }

  return (
    <Modal title="Yönetici ekle" onClose={onClose}>
      {add.isSuccess ? (
        <>
          <p className="secondary">Eklendi. Numara bir sonraki girişte yönetim paneline girebilir.</p>
          <div className="row row-end">
            <button type="button" className="button-primary button-compact" onClick={onClose}>
              Tamam
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="stack-sm">
          <p className="secondary">Şoför veya işveren olarak kayıtlı numara yönetici yapılamaz.</p>
          <label className="field">
            Telefon numarası
            <input type="tel" inputMode="numeric" placeholder="5XX XXX XX XX" value={input} onChange={(e) => setInput(e.target.value)} />
          </label>
          {invalid ? <ErrorNote>Numarayı 5 ile başlayan 10 hane olarak yaz.</ErrorNote> : null}
          {add.isError ? <ErrorNote>{errorText(add.error, 'Yönetici eklenemedi.')}</ErrorNote> : null}
          <div className="row row-end">
            <button type="button" className="button-secondary" onClick={onClose}>
              Vazgeç
            </button>
            <button type="submit" className="button-primary button-compact" disabled={add.isPending}>
              Ekle
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
