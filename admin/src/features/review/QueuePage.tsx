import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ApplicationSummary } from '../../api/types'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { maskPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { CheckIcon, ChevronRightIcon } from '../../ui/icons'
import { useQueue } from './api'
import { formatDateTime, formatWait, isLate } from './format'
import { applicantName, DOCUMENT_TITLES, ROLE_LABELS } from './texts'

type Filter = 'all' | 'driver' | 'shipper'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'driver', label: 'Şoför' },
  { id: 'shipper', label: 'İşveren' },
]

/** UC-08 adım 1: onay bekleyen başvurular, en uzun bekleyen en üstte. */
export function QueuePage() {
  const queue = useQueue()
  const [filter, setFilter] = useState<Filter>('all')
  const items = queue.data ?? []
  const rows = items.filter((a) => filter === 'all' || a.role === filter)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Onay bekleyen başvurular</h1>
          <p className="lead">En eski başvuru en üstte. 24 saati geçenler işaretlenir.</p>
        </div>
        <div role="group" aria-label="Rol filtresi" className="chips">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="chip"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label} · {f.id === 'all' ? items.length : items.filter((a) => a.role === f.id).length}
            </button>
          ))}
        </div>
      </div>
      <QueueBody isPending={queue.isPending} error={queue.error} rows={rows} />
    </div>
  )
}

function QueueBody({ isPending, error, rows }: { isPending: boolean; error: Error | null; rows: ApplicationSummary[] }) {
  if (isPending) return <p className="lead">Başvurular yükleniyor…</p>
  if (error) return <ErrorNote>{error instanceof ApiError ? error.message : 'Başvurular yüklenemedi.'}</ErrorNote>
  if (rows.length === 0) return <EmptyQueue />
  return <QueueTable rows={rows} />
}

function QueueTable({ rows }: { rows: ApplicationSummary[] }) {
  const now = useNow()
  return (
    <div className="table-box">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Başvuran</th>
            <th scope="col">Rol</th>
            <th scope="col">İncelenecek</th>
            <th scope="col">Gönderildi</th>
            <th scope="col">Bekleme</th>
            <th scope="col">
              <span className="visually-hidden">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <QueueRow key={row.userId} row={row} now={now} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function QueueRow({ row, now }: { row: ApplicationSummary; now: number }) {
  const sub = row.role === 'shipper' ? `Yetkili: ${row.fullName ?? '-'} · VKN ${row.taxNumber ?? '-'}` : maskPhone(row.phone)
  return (
    <tr>
      <td>
        <div className="cell-stack">
          <strong>{applicantName(row)}</strong>
          <span className="muted">{sub}</span>
        </div>
      </td>
      <td>
        <span className={`pill pill-${row.role}`}>{ROLE_LABELS[row.role]}</span>
      </td>
      <td>
        <div className="cell-stack">
          <span>{row.pendingDocuments.map((t) => DOCUMENT_TITLES[t]).join(', ')}</span>
          {row.resubmitted ? <span className="info-text">Yeniden gönderim · önceki onaylar korunuyor</span> : null}
          {row.kind === 'documentUpdate' ? <span className="info-text">Belge güncelleme · hesap açık</span> : null}
        </div>
      </td>
      <td className="secondary">{formatDateTime(row.submittedAt)}</td>
      <td>
        <span className={isLate(row.submittedAt, now) ? 'wait wait-late' : 'wait'}>{formatWait(row.submittedAt, now)}</span>
      </td>
      <td className="cell-action">
        <a className="button-secondary" href={hrefFor({ name: 'review', userId: row.userId })}>
          İncele <ChevronRightIcon size={16} />
        </a>
      </td>
    </tr>
  )
}

function EmptyQueue() {
  return (
    <div className="empty">
      <span className="empty-icon">
        <CheckIcon size={30} />
      </span>
      <strong>Bekleyen başvuru yok</strong>
      <span className="muted">Yeni başvuru geldiğinde bu listede görünür. Liste her dakika yenilenir.</span>
    </div>
  )
}
