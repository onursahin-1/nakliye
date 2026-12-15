import { useState, type FormEvent } from 'react'

import { ApiError } from '../../api/client'
import type { UserDetail } from '../../api/types'
import { hrefFor, navigate } from '../../app/router'
import { formatPhone, maskPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { ChevronLeftIcon } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { initials } from '../../ui/initials'
import { PageHero, StatStrip, type Stat } from '../../ui/PageHero'
import { money } from '../disputes/model'
import { formatDate, formatDateTime, splitDateTime } from '../review/format'
import { DOCUMENT_TITLES, ROLE_LABELS } from '../review/texts'
import { useAccountActions, useUser } from './api'
import { RatingsSection } from './RatingsSection'
import { historyText, lastLoginText, ratingText, STATUS_LABELS, TRAILER_LABELS } from './texts'

const MIN_REASON = 5

const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback)

/** Kullanıcı hesabı: bilgiler, hesap geçmişi; askıya al, askıdan çıkar, sil. */
export function UserPage({ userId, adminId }: { userId: string; adminId: string }) {
  const user = useUser(userId)

  if (user.isPending) return <p className="page lead">Hesap yükleniyor…</p>
  if (user.isError) {
    return (
      <div className="page">
        <BackLink />
        <ErrorNote>{errorText(user.error, 'Hesap yüklenemedi.')}</ErrorNote>
      </div>
    )
  }
  return <Account key={userId} detail={user.data} isSelf={user.data.id === adminId} />
}

function BackLink() {
  return (
    <a href={hrefFor({ name: 'users' })} className="back-link">
      <ChevronLeftIcon size={16} /> Kullanıcılara dön
    </a>
  )
}

function titleOf(detail: UserDetail): string {
  if (detail.role === 'shipper' && detail.companyName) return detail.companyName
  if (detail.role === 'admin') return 'Yönetici'
  return detail.fullName ?? 'Adı girilmemiş'
}

function Account({ detail, isSelf }: { detail: UserDetail; isSelf: boolean }) {
  const [dialog, setDialog] = useState<'suspend' | 'delete' | null>(null)
  const close = () => setDialog(null)

  return (
    <div className="page page-wide">
      <AccountHeader detail={detail} isSelf={isSelf} />
      {detail.status === 'suspended' ? (
        <div className="banner-error banner-stack">
          <strong>Hesap askıda; kullanıcı giriş yapamıyor.</strong>
          <span>Gerekçe: {detail.suspensionReason}</span>
        </div>
      ) : null}

      <div className="review-layout">
        <div className="viewer-column">
          <Facts detail={detail} />
          <section className="card stack-sm">
            <h2 className="section-title">Hesap geçmişi</h2>
            <ul className="history">
              {detail.history.map((item, i) => (
                <li key={i}>
                  {formatDateTime(item.at)} · {historyText(item)}
                  {item.actorPhone ? ` (${maskPhone(item.actorPhone)})` : ''}
                </li>
              ))}
            </ul>
          </section>
          {detail.role === 'admin' ? null : <RatingsSection userId={detail.id} />}
        </div>
        <aside aria-label="Hesap işlemleri" className="decision-column actions-column">
          <p className="hero-kicker hero-kicker-accent">HESAP İŞLEMLERİ</p>
          <Actions detail={detail} onSuspend={() => setDialog('suspend')} onDelete={() => setDialog('delete')} />
        </aside>
      </div>

      {dialog === 'suspend' ? <SuspendDialog detail={detail} onClose={close} /> : null}
      {dialog === 'delete' ? <DeleteDialog detail={detail} onClose={close} /> : null}
    </div>
  )
}

function AccountHeader({ detail, isSelf }: { detail: UserDetail; isSelf: boolean }) {
  const approved = detail.documents.filter((d) => d.status === 'approved').length
  return (
    <PageHero
      back={{ href: hrefFor({ name: 'users' }), label: 'Kullanıcılara dön' }}
      avatar={initials(titleOf(detail))}
      title={titleOf(detail)}
      actions={
        <>
          <span className={`pill pill-${detail.role}`}>{ROLE_LABELS[detail.role]}</span>
          {isSelf ? <span className="pill pill-info">Sen</span> : null}
        </>
      }
    >
      <StatStrip
        label="Hesap özeti"
        stats={[
          { label: 'Hesap', value: STATUS_LABELS[detail.status], highlight: detail.status === 'suspended' },
          lastLoginStat(detail.lastLoginAt),
          ...(detail.role === 'admin'
            ? [{ label: 'Kayıt', value: formatDate(detail.createdAt.slice(0, 10)) }]
            : [
                { label: 'Emanette', value: money(detail.heldInEscrow), sub: 'ödemesi bekleyen işler' },
                { label: 'Belge', value: `${approved} / ${detail.documents.length}`, sub: 'onaylı' },
              ]),
        ]}
      />
    </PageHero>
  )
}

/** Şeritte tarih ile saat ayrı satırda; hiç giriş yoksa "Yok". */
function lastLoginStat(lastLoginAt: string | null): Stat {
  if (!lastLoginAt) return { label: 'Son giriş', value: 'Yok', sub: 'hiç giriş yapmadı' }
  const [day, time] = splitDateTime(lastLoginAt)
  return { label: 'Son giriş', value: day, sub: time }
}

function Facts({ detail }: { detail: UserDetail }) {
  const vehicle = detail.vehicles[0]
  return (
    <section className="card stack-sm">
      <h2 className="section-title">Hesap</h2>
      <dl className="facts">
        <dt>Telefon</dt>
        <dd>{formatPhone(detail.phone)}</dd>
        {detail.role === 'shipper' ? (
          <>
            <dt>Yetkili</dt>
            <dd>{detail.fullName ?? '-'}</dd>
            <dt>VKN</dt>
            <dd>{detail.taxNumber ?? '-'}</dd>
          </>
        ) : null}
        <dt>Kayıt</dt>
        <dd>{formatDateTime(detail.createdAt)}</dd>
        <dt>Son giriş</dt>
        <dd>{lastLoginText(detail.lastLoginAt)}</dd>
        {detail.role !== 'admin' ? (
          <>
            <dt>Puan</dt>
            <dd>{ratingLine(detail)}</dd>
            <dt>Belgeler</dt>
            <dd>{documentsText(detail)}</dd>
          </>
        ) : null}
        {vehicle ? (
          <>
            <dt>Araç</dt>
            <dd>
              {vehicle.plate} · {TRAILER_LABELS[vehicle.trailerType]} · {vehicle.capacityTons} t
            </dd>
          </>
        ) : null}
      </dl>
    </section>
  )
}

function ratingLine(detail: UserDetail): string {
  const rating = ratingText(detail.ratingAverage, detail.ratingCount)
  return rating ? `${rating.value} / 5 · ${rating.count}` : 'Henüz puan almadı'
}

const DOC_STATUS = { pending: 'inceleniyor', approved: 'onaylı', rejected: 'reddedildi' } as const

function documentsText(detail: UserDetail): string {
  if (detail.documents.length === 0) return 'Yüklenmedi'
  return detail.documents
    .map((d) => `${DOCUMENT_TITLES[d.type]} (${DOC_STATUS[d.status]}${d.validUntil ? `, ${formatDate(d.validUntil)}'e kadar` : ''})`)
    .join(', ')
}

/** Görünen bir düğme kapalıysa nedeni; askıdaki hesapta yalnızca silmenin nedeni önemli. */
function blockNote(detail: UserDetail): string | null {
  if (detail.status === 'suspended') return detail.canDelete ? null : detail.blockReason
  return detail.blockReason
}

type ActionsProps = { detail: UserDetail; onSuspend: () => void; onDelete: () => void }

function Actions({ detail, onSuspend, onDelete }: ActionsProps) {
  const actions = useAccountActions(detail.id)
  return (
    <>
      {detail.status === 'suspended' ? (
        <section className="card stack-sm">
          <h2 className="card-title">Hesabı aç</h2>
          <p className="secondary small">Kullanıcı yeniden giriş yapabilir; askıya alınmadan önceki durumuna döner.</p>
          {actions.reactivate.isError ? <ErrorNote>{errorText(actions.reactivate.error, 'Hesap açılamadı.')}</ErrorNote> : null}
          <button type="button" className="button-primary button-compact" disabled={actions.reactivate.isPending} onClick={() => actions.reactivate.mutate()}>
            Askıdan çıkar
          </button>
        </section>
      ) : (
        <section className="card stack-sm">
          <h2 className="card-title">Askıya al</h2>
          <p className="secondary small">Kullanıcı hemen oturumdan düşer ve giriş yapamaz. Belgeleri ve geçmişi korunur; istediğinde geri açabilirsin.</p>
          <button type="button" className="button-danger-outline" disabled={!detail.canSuspend} onClick={onSuspend}>
            Hesabı askıya al
          </button>
        </section>
      )}
      <section className="card card-danger stack-sm">
        <h2 className="card-title danger-text-strong">Hesabı sil</h2>
        <p className="secondary small">
          Ad, telefon ve belgeler kalıcı olarak silinir. Tamamlanmış işler, ödemeler ve kararlar "silinmiş kullanıcı" adıyla kalır. Numara yeniden kayıt
          olabilir. Geri alınamaz.
        </p>
        <button type="button" className="button-danger" disabled={!detail.canDelete} onClick={onDelete}>
          Hesabı sil
        </button>
      </section>
      {blockNote(detail) ? <p className="muted small">{blockNote(detail)}</p> : null}
    </>
  )
}

function SuspendDialog({ detail, onClose }: { detail: UserDetail; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const { suspend } = useAccountActions(detail.id)
  const tooShort = reason.trim().length < MIN_REASON

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!tooShort) suspend.mutate(reason.trim(), { onSuccess: onClose })
  }

  return (
    <Modal title={`${titleOf(detail)} askıya alınsın mı?`} onClose={onClose}>
      <form onSubmit={submit} className="stack-sm">
        <label className="field">
          Gerekçe (kullanıcı giriş yapmaya çalışınca görür, hesap geçmişine yazılır)
          <textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {suspend.isError ? <ErrorNote>{errorText(suspend.error, 'Hesap askıya alınamadı.')}</ErrorNote> : null}
        <div className="row row-end">
          <button type="button" className="button-secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="button-danger" disabled={tooShort || suspend.isPending}>
            Askıya al
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteDialog({ detail, onClose }: { detail: UserDetail; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [digits, setDigits] = useState('')
  const { remove } = useAccountActions(detail.id)
  const ready = reason.trim().length >= MIN_REASON && digits === detail.phone.slice(-4)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) remove.mutate(reason.trim(), { onSuccess: () => navigate({ name: 'users' }) })
  }

  return (
    <Modal title="Hesap kalıcı olarak silinsin mi?" tone="danger" onClose={onClose}>
      <form onSubmit={submit} className="stack-sm">
        <p className="secondary">Ad, telefon ve yüklenen belgeler silinir. Bu işlem geri alınamaz.</p>
        <label className="field">
          Gerekçe
          <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="ör. Kullanıcı hesabının silinmesini istedi." />
        </label>
        <label className="field">
          Onaylamak için telefonun son 4 hanesini yaz
          <input
            inputMode="numeric"
            maxLength={4}
            value={digits}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, ''))}
            className="digits"
          />
        </label>
        {remove.isError ? <ErrorNote>{errorText(remove.error, 'Hesap silinemedi.')}</ErrorNote> : null}
        <div className="row row-end">
          <button type="button" className="button-secondary" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="button-danger" disabled={!ready || remove.isPending}>
            Kalıcı olarak sil
          </button>
        </div>
      </form>
    </Modal>
  )
}
