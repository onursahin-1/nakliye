import type { ReviewDocument } from '../../api/types'
import { CheckIcon, CloseIcon } from '../../ui/icons'
import { decisionActions, emptyDecision, MIN_REASON_LENGTH, type DocDecision, type Expiry } from './decisions'
import { formatDate, formatDateTime } from './format'
import { DOCUMENT_TITLES, REJECTION_REASONS } from './texts'

type Props = {
  document: ReviewDocument
  decision: DocDecision | undefined
  expiry: Expiry
  selected: boolean
  /** Karar verilebilir mi (başvuru inceleme bekliyor ve henüz gönderilmedi). */
  editable: boolean
  showErrors: boolean
  onSelect: () => void
  onChange: (next: DocDecision) => void
}

function metaOf(document: ReviewDocument): string {
  const validity = document.validUntil ? `Geçerlilik ${formatDate(document.validUntil)}` : 'Süresiz'
  const pages = document.type === 'driverLicense' ? 'ön ve arka yüz' : `${document.files.length} sayfa`
  return document.type === 'taxCertificate' ? pages : `${validity} · ${pages}`
}

function pillOf(document: ReviewDocument, decision: DocDecision) {
  if (document.status === 'approved') return { text: 'Onaylı', tone: 'good' }
  if (document.status === 'rejected') return { text: 'Reddedildi', tone: 'bad' }
  if (decision.choice === 'approve') return { text: 'Onaylanacak', tone: 'good' }
  if (decision.choice === 'reject') return { text: 'Reddedilecek', tone: 'bad' }
  return null
}

/** UC-08 adım 3: tek belge için onay ya da gerekçeli ret. */
export function DecisionCard({ document, decision = emptyDecision, expiry, selected, editable, showErrors, onSelect, onChange }: Props) {
  const decidable = editable && document.status === 'pending'
  return (
    <div className={selected ? 'decision-card decision-card-selected' : 'decision-card'}>
      <CardHead document={document} decision={decision} expiry={expiry} onSelect={onSelect} />
      {editable ? <ApprovedNote document={document} /> : null}
      {decidable ? <Choices decision={decision} expired={expiry.expired} onChange={onChange} /> : null}
      {decidable && decision.choice === 'reject' ? (
        <ReasonEditor document={document} decision={decision} showErrors={showErrors} onChange={onChange} />
      ) : null}
    </div>
  )
}

type HeadProps = { document: ReviewDocument; decision: DocDecision; expiry: Expiry; onSelect: () => void }

function CardHead({ document, decision, expiry, onSelect }: HeadProps) {
  const pill = pillOf(document, decision)
  return (
    <div className="decision-head">
      <button type="button" className="decision-title" onClick={onSelect}>
        <strong>{DOCUMENT_TITLES[document.type]}</strong>
        <span className="muted">{metaOf(document)}</span>
        {expiry.warning ? <span className={expiry.expired ? 'danger-text' : 'warn-text'}>{expiry.warning}</span> : null}
      </button>
      {pill ? <span className={`pill pill-${pill.tone}`}>{pill.text}</span> : null}
    </div>
  )
}

function ApprovedNote({ document }: { document: ReviewDocument }) {
  if (document.status !== 'approved' || !document.reviewedAt) return null
  return <span className="muted">{formatDateTime(document.reviewedAt)} tarihinde onaylandı; yeniden incelenmez.</span>
}

function Choices({ decision, expired, onChange }: { decision: DocDecision; expired: boolean; onChange: (d: DocDecision) => void }) {
  return (
    <div className="choices">
      <button
        type="button"
        className="choice choice-approve"
        aria-pressed={decision.choice === 'approve'}
        disabled={expired}
        onClick={() => onChange(decisionActions.choose(decision, 'approve'))}
      >
        <CheckIcon size={16} /> Onayla
      </button>
      <button
        type="button"
        className="choice choice-reject"
        aria-pressed={decision.choice === 'reject'}
        onClick={() => onChange(decisionActions.choose(decision, 'reject'))}
      >
        <CloseIcon size={16} /> Reddet
      </button>
    </div>
  )
}

type ReasonProps = { document: ReviewDocument; decision: DocDecision; showErrors: boolean; onChange: (d: DocDecision) => void }

function ReasonEditor({ document, decision, showErrors, onChange }: ReasonProps) {
  const id = `reason-${document.id}`
  const tooShort = decision.note.trim().length < MIN_REASON_LENGTH
  return (
    <div className="reason">
      <span className="label">Ret gerekçesi</span>
      <div role="group" aria-label="Hazır gerekçeler" className="chips">
        {REJECTION_REASONS.map((r) => (
          <button
            key={r.id}
            type="button"
            className="chip chip-danger"
            aria-pressed={decision.reasonId === r.id}
            onClick={() => onChange(decisionActions.pickReason(decision, r.id))}
          >
            {r.label}
          </button>
        ))}
      </div>
      <label htmlFor={id} className="label-muted">
        Kullanıcıya gösterilecek açıklama
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={500}
        value={decision.note}
        onChange={(e) => onChange(decisionActions.setNote(decision, e.target.value))}
      />
      {showErrors && tooShort ? <span className="danger-text">Gerekçe yaz ya da hazır gerekçelerden birini seç.</span> : null}
    </div>
  )
}
