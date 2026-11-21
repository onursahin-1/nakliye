import { ApiError } from '../../api/client'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { ErrorNote } from '../../ui/ErrorNote'
import { CheckIcon, ChevronRightIcon } from '../../ui/icons'
import { formatDateTime } from '../review/format'
import { useDisputes, type DisputeQueueItem } from './api'
import { money, REASON_LABELS, SIDE_LABELS } from './model'

/** UC-14 adım 5: karar bekleyen itirazlar, en eskisi en üstte. */
export function DisputesPage() {
  const disputes = useDisputes()
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Karar bekleyen itirazlar</h1>
          <p className="lead">Ödeme karar verilene kadar emanette. Karşı taraf yanıt verince ya da 48 saat dolunca karar verilebilir.</p>
        </div>
      </div>
      <Body isPending={disputes.isPending} error={disputes.error} rows={disputes.data ?? []} />
    </div>
  )
}

function Body({ isPending, error, rows }: { isPending: boolean; error: Error | null; rows: DisputeQueueItem[] }) {
  if (isPending) return <p className="lead">İtirazlar yükleniyor…</p>
  if (error) return <ErrorNote>{error instanceof ApiError ? error.message : 'İtirazlar yüklenemedi.'}</ErrorNote>
  if (rows.length === 0) {
    return (
      <div className="empty">
        <span className="empty-icon">
          <CheckIcon size={30} />
        </span>
        <strong>Bekleyen itiraz yok</strong>
        <span className="muted">Yeni itiraz açıldığında bu listede görünür. Liste her dakika yenilenir.</span>
      </div>
    )
  }
  return (
    <div className="table-box">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Güzergah</th>
            <th scope="col">Taraflar</th>
            <th scope="col">Neden</th>
            <th scope="col">Açıldı</th>
            <th scope="col">Durum</th>
            <th scope="col">
              <span className="visually-hidden">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.jobId} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Row({ row }: { row: DisputeQueueItem }) {
  const now = useNow()
  const waiting = !row.responded && now < new Date(row.responseDueAt).getTime()
  return (
    <tr>
      <td>
        <div className="cell-stack">
          <strong>
            {row.pickupProvince} → {row.deliveryProvince}
          </strong>
          <span className="muted">{money(row.freight)} navlun</span>
        </div>
      </td>
      <td>
        <div className="cell-stack">
          <span>{row.shipperName}</span>
          <span className="muted">{row.driverName}</span>
        </div>
      </td>
      <td>
        <div className="cell-stack">
          <span>{REASON_LABELS[row.reason]}</span>
          <span className="muted">{SIDE_LABELS[row.openedBy]} açtı</span>
        </div>
      </td>
      <td className="secondary">{formatDateTime(row.openedAt)}</td>
      <td>
        {row.responded ? <span className="pill pill-info">Yanıt geldi</span> : null}
        {!row.responded && !waiting ? <span className="pill pill-warn">Yanıt süresi doldu</span> : null}
        {waiting ? <span className="pill pill-muted">Yanıt bekleniyor · {formatDateTime(row.responseDueAt)}</span> : null}
      </td>
      <td className="cell-action">
        <a className="button-secondary" href={hrefFor({ name: 'dispute', jobId: row.jobId })}>
          İncele <ChevronRightIcon size={16} />
        </a>
      </td>
    </tr>
  )
}
