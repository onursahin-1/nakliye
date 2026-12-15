import { useState } from 'react'

import { ApiError } from '../../api/client'
import { useAdminSummary } from '../../api/summary'
import type { AdminSummary, ApplicationSummary } from '../../api/types'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { maskPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { initials } from '../../ui/initials'
import { PageHero, StatStrip, type Stat } from '../../ui/PageHero'
import { CheckIcon, ChevronRightIcon } from '../../ui/icons'
import { money } from '../disputes/model'
import { useQueue } from './api'
import { formatDateTime, formatWait, isLate } from './format'
import { applicantName, DOCUMENT_TITLES, ROLE_LABELS } from './texts'

type Filter = 'all' | 'driver' | 'shipper'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'driver', label: 'Şoför' },
  { id: 'shipper', label: 'İşveren' },
]

const TODAY = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Europe/Istanbul' })

/** UC-08 adım 1: onay bekleyen başvurular, en uzun bekleyen en üstte (tasarım: B3 "koyu bilet"). */
export function QueuePage() {
  const queue = useQueue()
  const summary = useAdminSummary()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('all')
  const items = queue.data ?? []
  const rows = items.filter((a) => filter === 'all' || a.role === filter)
  const late = items.filter((a) => isLate(a.submittedAt, now)).length

  return (
    <div className="page">
      <PageHero
        kicker={TODAY.format(now)}
        title="Onay bekleyen başvurular"
        lead="En eski başvuru en üstte. 24 saati geçenler işaretlenir."
        actions={<RoleFilter items={items} filter={filter} onChange={setFilter} />}
      >
        <StatStrip
          label="Başvuru özeti"
          stats={[
            { label: 'Bekleyen', value: items.length, sub: 'en eski en üstte' },
            { label: '24 saati geçen', value: late, sub: 'öncelikli', highlight: late > 0 },
            ...summaryStats(summary.data),
          ]}
        />
      </PageHero>
      <QueueBody isPending={queue.isPending} error={queue.error} rows={rows} now={now} />
    </div>
  )
}

/**
 * Taslaktaki "Bugün karar" ve "Emanette" (GET /admin/summary). Özet gelmediyse ya da okunamadıysa çizgi gösterilir;
 * kuyruk özetten bağımsız çalışmaya devam eder.
 */
function summaryStats(summary: AdminSummary | undefined): Stat[] {
  if (!summary) {
    return [
      { label: 'Bugün karar', value: '–' },
      { label: 'Emanette', value: '–' },
    ]
  }
  return [
    {
      label: 'Bugün karar',
      value: summary.totalDecisions,
      sub: `${summary.applicationDecisions} başvuru · ${summary.disputeDecisions} itiraz`,
    },
    { label: 'Emanette', value: money(summary.heldInEscrow), sub: `${summary.jobsInEscrow} işte` },
  ]
}

function RoleFilter({ items, filter, onChange }: { items: ApplicationSummary[]; filter: Filter; onChange: (f: Filter) => void }) {
  return (
        <div role="group" aria-label="Rol filtresi" className="chips">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="chip"
              aria-pressed={filter === f.id}
              onClick={() => onChange(f.id)}
            >
              {f.label} · {f.id === 'all' ? items.length : items.filter((a) => a.role === f.id).length}
            </button>
          ))}
        </div>
  )
}

function QueueBody({ isPending, error, rows, now }: { isPending: boolean; error: Error | null; rows: ApplicationSummary[]; now: number }) {
  if (isPending) return <p className="lead">Başvurular yükleniyor…</p>
  if (error) return <ErrorNote>{error instanceof ApiError ? error.message : 'Başvurular yüklenemedi.'}</ErrorNote>
  if (rows.length === 0) return <EmptyQueue />
  return <QueueTable rows={rows} now={now} />
}

function QueueTable({ rows, now }: { rows: ApplicationSummary[]; now: number }) {
  return (
    <div className="ticket-box">
      <table className="table ticket-table">
        <thead>
          <tr>
            <th scope="col">Başvuran</th>
            <th scope="col">Rol</th>
            <th scope="col">İncelenecek</th>
            <th scope="col">Gönderildi</th>
            <th scope="col">
              <span className="visually-hidden">İşlem</span>
            </th>
            <th scope="col">Bekleme</th>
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
  const late = isLate(row.submittedAt, now)
  return (
    <tr>
      <td>
        <div className="person">
          <span className="avatar" aria-hidden="true">
            {initials(applicantName(row))}
          </span>
          <div className="cell-stack">
            <strong>{applicantName(row)}</strong>
            <span className="muted">{sub}</span>
          </div>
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
      <td className="cell-action">
        <a className="button-dark" href={hrefFor({ name: 'review', userId: row.userId })}>
          İncele <ChevronRightIcon size={16} />
        </a>
      </td>
      <td className={late ? 'stub stub-yellow' : 'stub'}>
        <span className="stub-kicker">{late ? 'Gecikti' : 'Bekliyor'}</span>
        <span className={late ? 'stub-value wait-late' : 'stub-value'}>{formatWait(row.submittedAt, now)}</span>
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
