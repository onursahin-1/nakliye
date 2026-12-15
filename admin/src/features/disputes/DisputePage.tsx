import { useState } from 'react'

import { ApiError } from '../../api/client'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { formatPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { ChevronLeftIcon } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { PageHero, StatStrip } from '../../ui/PageHero'
import { formatDateTime } from '../review/format'
import {
  useDispute,
  useDisputeDecision,
  useDisputeMessages,
  useEventPhoto,
  useMessagePhoto,
  type Dispute,
  type DisputeDecision,
  type DisputedJob,
  type JobEvent,
  type Message,
  type Party,
} from './api'
import {
  canDecide,
  DECISION_LABELS,
  emptyForm,
  formError,
  MAX_REASON,
  money,
  parseAmount,
  payoutShare,
  sliderStep,
  sliderValue,
  REASON_LABELS,
  EVENT_LABELS,
  photoButtonLabel,
  SIDE_LABELS,
  splitOf,
  type DecisionForm,
} from './model'

const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback)

/** UC-14 adım 5–7: iki tarafın kanıtları, durum geçmişi ve karar. */
export function DisputePage({ jobId }: { jobId: string }) {
  const job = useDispute(jobId)
  if (job.isPending) return <p className="page lead">İtiraz yükleniyor…</p>
  if (job.isError) {
    return (
      <div className="page">
        <BackLink />
        <ErrorNote>{errorText(job.error, 'İtiraz yüklenemedi.')}</ErrorNote>
      </div>
    )
  }
  return <Review key={jobId} job={job.data} />
}

function BackLink() {
  return (
    <a href={hrefFor({ name: 'disputes' })} className="back-link">
      <ChevronLeftIcon size={16} /> İtirazlara dön
    </a>
  )
}

function Review({ job }: { job: DisputedJob }) {
  const dispute = job.dispute
  return (
    <div className="page page-wide">
      <PageHero
        back={{ href: hrefFor({ name: 'disputes' }), label: 'İtirazlara dön' }}
        kicker={dispute ? `İtiraz · ${REASON_LABELS[dispute.reason]}` : 'İş'}
        title={`${job.pickup.province} → ${job.delivery.province}`}
        actions={dispute?.responded ? <span className="pill pill-info">Karşı taraf yanıt verdi</span> : null}
      >
        <StatStrip
          label="Ödeme"
          stats={[
            { label: 'Navlun', value: money(job.freight), sub: dispute ? 'karar verilene kadar emanette' : null },
            { label: 'Platform payı', value: money(job.platformFee) },
            { label: 'Şoför payı', value: money(job.driverPayout), highlight: true },
          ]}
        />
      </PageHero>
      <div className="review-layout">
        <div className="viewer-column">
          {dispute ? <DisputeCard dispute={dispute} /> : null}
          <div className="party-row">
            <PartyCard title="İşveren" party={job.shipper} />
            <PartyCard title="Şoför" party={job.driver} extra={job.vehicle?.plate ?? null} />
          </div>
          <History job={job} />
          <Messages jobId={job.id} />
        </div>
        {dispute ? (
          <aside className="decision-column decision-dark">
            <DecisionPanel job={job} dispute={dispute} />
          </aside>
        ) : null}
      </div>
    </div>
  )
}

function DisputeCard({ dispute }: { dispute: Dispute }) {
  return (
    <section className="card" aria-label="İtiraz">
      <h2 className="card-title">İtiraz · {REASON_LABELS[dispute.reason]}</h2>
      <p>“{dispute.description}”</p>
      <dl className="facts">
        <dt>Açan</dt>
        <dd>
          {SIDE_LABELS[dispute.openedBy]} · {formatDateTime(dispute.openedAt)}
        </dd>
        <dt>Yanıt</dt>
        <dd>{dispute.responded ? 'Karşı taraf yanıt verdi' : `Bekleniyor · son: ${formatDateTime(dispute.responseDueAt)}`}</dd>
      </dl>
    </section>
  )
}

function PartyCard({ title, party, extra = null }: { title: string; party: Party; extra?: string | null }) {
  return (
    <section className="card" aria-label={title}>
      <h2 className="card-title">{title}</h2>
      <strong>{party.name}</strong>
      {party.contactName ? <div className="muted">Yetkili: {party.contactName}</div> : null}
      {extra ? <div className="muted">{extra}</div> : null}
      <div>{formatPhone(party.phone)}</div>
    </section>
  )
}

/** UC-12 durum geçmişi; teslim ve itiraz fotoğrafları istenince yüklenir. */
function History({ job }: { job: DisputedJob }) {
  return (
    <section className="card" aria-label="Durum geçmişi">
      <h2 className="card-title">Durum geçmişi ve kanıtlar</h2>
      <ol className="history">
        {job.events.map((event) => (
          <EventItem key={event.id} jobId={job.id} event={event} />
        ))}
      </ol>
    </section>
  )
}

function EventItem({ jobId, event }: { jobId: string; event: JobEvent }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <strong>{EVENT_LABELS[event.status] ?? event.status}</strong>{' '}
      <span className="muted">
        · {SIDE_LABELS[event.actor]} · {formatDateTime(event.at)}
      </span>
      {event.note ? <div>{event.note}</div> : null}
      {event.hasPhoto && !open ? (
        <div>
          <button type="button" className="link-button" onClick={() => setOpen(true)}>
            {photoButtonLabel(event.status)}
          </button>
        </div>
      ) : null}
      {event.hasPhoto && open ? <EventPhoto jobId={jobId} eventId={event.id} /> : null}
    </li>
  )
}

function EventPhoto({ jobId, eventId }: { jobId: string; eventId: string }) {
  const photo = useEventPhoto(jobId, eventId)
  if (photo.error) return <ErrorNote>Fotoğraf yüklenemedi.</ErrorNote>
  if (!photo.url) return <span className="muted">Fotoğraf yükleniyor…</span>
  return <img src={photo.url} alt="Kanıt fotoğrafı" className="viewer-image" />
}

/** UC-14 adım 5: tarafların yazışması (UC-13); kanıt olarak okunur. */
function Messages({ jobId }: { jobId: string }) {
  const list = useDisputeMessages(jobId)
  const items = list.data?.messages ?? []
  return (
    <section className="card" aria-label="Yazışma">
      <h2 className="card-title">Yazışma</h2>
      {list.isPending ? <p className="muted">Yazışma yükleniyor…</p> : null}
      {list.isError ? <ErrorNote>{errorText(list.error, 'Yazışma yüklenemedi.')}</ErrorNote> : null}
      {list.isSuccess && items.length === 0 ? <p className="muted">Taraflar uygulama içinde yazışmamış.</p> : null}
      <ol className="history">
        {items.map((message) => (
          <MessageItem key={message.id} jobId={jobId} message={message} />
        ))}
      </ol>
    </section>
  )
}

function MessageItem({ jobId, message }: { jobId: string; message: Message }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <strong>{SIDE_LABELS[message.sender]}</strong> <span className="muted">· {formatDateTime(message.sentAt)}</span>
      <div>{message.body}</div>
      {message.hasPhoto && !open ? (
        <button type="button" className="link-button" onClick={() => setOpen(true)}>
          Fotoğrafı göster
        </button>
      ) : null}
      {message.hasPhoto && open ? <MessagePhoto jobId={jobId} messageId={message.id} /> : null}
    </li>
  )
}

function MessagePhoto({ jobId, messageId }: { jobId: string; messageId: string }) {
  const photo = useMessagePhoto(jobId, messageId)
  if (photo.error) return <ErrorNote>Fotoğraf yüklenemedi.</ErrorNote>
  if (!photo.url) return <span className="muted">Fotoğraf yükleniyor…</span>
  return <img src={photo.url} alt="Mesaj fotoğrafı" className="viewer-image" />
}

function DecisionPanel({ job, dispute }: { job: DisputedJob; dispute: Dispute }) {
  const now = useNow()
  if (dispute.status !== 'open') return <Outcome dispute={dispute} />
  if (!canDecide(dispute, now)) {
    return (
      <section className="card" aria-label="Karar">
        <h2 className="card-title">Karar</h2>
        <p className="muted">Karşı tarafın yanıtı bekleniyor. Yanıt gelince ya da {formatDateTime(dispute.responseDueAt)} itibarıyla karar verebilirsin.</p>
      </section>
    )
  }
  return <DecisionFormCard job={job} />
}

function Outcome({ dispute }: { dispute: Dispute }) {
  const text = dispute.status === 'withdrawn' ? 'İtiraz geri çekildi; ödeme şoföre aktarıldı.' : `${dispute.decision ? DECISION_LABELS[dispute.decision] : ''} · şoföre ${money(dispute.driverAmount ?? 0)}, işverene ${money(dispute.shipperRefund ?? 0)}`
  return (
    <section className="card" aria-label="Karar">
      <h2 className="card-title">Sonuç</h2>
      <p className="result result-good">{text}</p>
    </section>
  )
}

const DECISIONS: DisputeDecision[] = ['fullPaymentToDriver', 'partialPayment', 'refundToShipper']

/** Karar formunun durumu: seçim, doğrulama, önizleme ve onaydan sonra gönderme. */
function useDecisionForm(job: DisputedJob) {
  const decide = useDisputeDecision(job.id)
  const [form, setForm] = useState<DecisionForm>(emptyForm)
  const [showError, setShowError] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const problem = formError(form, job.driverPayout)
  const split = form.decision ? splitOf(form.decision, parseAmount(form.amount), job) : null
  const submit = () => {
    setShowError(true)
    if (!problem) setConfirming(true)
  }
  const send = () => {
    if (!form.decision) return
    const amount = form.decision === 'partialPayment' ? parseAmount(form.amount) : null
    decide.mutate({ decision: form.decision, driverAmount: amount, reason: form.reason.trim() }, { onSettled: () => setConfirming(false) })
  }
  return { decide, form, setForm, error: showError ? problem : null, confirming, setConfirming, split, submit, send }
}

function DecisionFormCard({ job }: { job: DisputedJob }) {
  const { decide, form, setForm, error, confirming, setConfirming, split, submit, send } = useDecisionForm(job)
  return (
    <section className="card" aria-label="Karar">
      <h2 className="card-title">Karar</h2>
      <div role="group" aria-label="Karar seçenekleri" className="options">
        {DECISIONS.map((decision) => (
          <button key={decision} type="button" className="option" aria-pressed={form.decision === decision} onClick={() => setForm({ ...form, decision })}>
            <span className="option-dot" aria-hidden="true" />
            {DECISION_LABELS[decision]}
          </button>
        ))}
      </div>
      {form.decision === 'partialPayment' ? <AmountField value={form.amount} max={job.driverPayout} onChange={(amount) => setForm({ ...form, amount })} /> : null}
      <label className="field">
        <span className="label">Gerekçe (iki tarafa gösterilir)</span>
        <textarea rows={3} maxLength={MAX_REASON} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
      </label>
      {split ? <p className="muted">{splitText(split)}</p> : null}
      {error ? <span className="danger-text">{error}</span> : null}
      {decide.isError ? <ErrorNote>{errorText(decide.error, 'Karar kaydedilemedi.')}</ErrorNote> : null}
      <button type="button" className="button-primary" onClick={submit} disabled={decide.isPending}>
        Kararı uygula
      </button>
      <p className="muted small">Onaydan sonra para hareketi geri alınamaz.</p>
      {confirming && split && form.decision ? (
        <ConfirmDialog decision={form.decision} split={split} busy={decide.isPending} onCancel={() => setConfirming(false)} onConfirm={send} />
      ) : null}
    </section>
  )
}

type Split = { driver: number; shipper: number }

const splitText = (split: Split) => `Şoföre ${money(split.driver)} · işverene iade ${money(split.shipper)}`

/**
 * Kısmi ödeme: kaydırıcı ve tutar alanı aynı değeri gösterir. Üst sınır itiraz ayrıntısındaki şoför payı (`driverPayout`);
 * sunucu 0 < tutar < şoför payı ister, uçlara çekilen kaydırıcıda formError aynı uyarıyı verir. Kuruş gerekiyorsa
 * tutar alanına yazılır; kaydırıcı tam liraya yuvarlar.
 */
function AmountField({ value, max, onChange }: { value: string; max: number; onChange: (value: string) => void }) {
  const amount = sliderValue(value, max)
  return (
    <div className="amount-field">
      <label className="field">
        <span className="label">Şoföre geçecek tutar (en fazla {money(max)})</span>
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input
        type="range"
        className="amount-slider"
        aria-label="Kısmi ödeme kaydırıcısı"
        aria-valuetext={money(amount)}
        min={0}
        max={max}
        step={sliderStep(max)}
        value={amount}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="amount-scale muted small" aria-hidden="true">
        <span>₺0</span>
        <span>{payoutShare(amount, max)}</span>
        <span>{money(max)}</span>
      </div>
    </div>
  )
}

type ConfirmProps = { decision: DisputeDecision; split: Split; busy: boolean; onCancel: () => void; onConfirm: () => void }

/** Para emanetten çıkmadan önce son onay; karar geri alınamaz. */
function ConfirmDialog({ decision, split, busy, onCancel, onConfirm }: ConfirmProps) {
  return (
    <Modal title="Karar uygulansın mı?" onClose={onCancel}>
      <p>
        {DECISION_LABELS[decision]}: şoföre {money(split.driver)}, işverene iade {money(split.shipper)}. Para emanetten çıkar ve iş tamamlanır. Bu geri alınamaz.
      </p>
      <div className="row-end">
        <button type="button" className="button-secondary" onClick={onCancel}>
          Vazgeç
        </button>
        <button type="button" className="button-primary" onClick={onConfirm} disabled={busy}>
          Evet, uygula
        </button>
      </div>
    </Modal>
  )
}
