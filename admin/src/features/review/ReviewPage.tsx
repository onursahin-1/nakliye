import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ApplicationDetail, DecisionResult } from '../../api/types'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { formatPhone, maskPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { ChevronLeftIcon } from '../../ui/icons'
import { useApplication, useDecision, useQueue } from './api'
import { DecisionCard } from './DecisionCard'
import { evaluate, expiryOf, isResubmission, pendingDocuments, toRequest, type Decisions, type Outcome } from './decisions'
import { DocumentViewer } from './DocumentViewer'
import { formatDateTime, formatWait } from './format'
import { applicantName, DOCUMENT_TITLES, ROLE_LABELS } from './texts'

/** UC-08 adım 2–5: başvuruyu incele, her belgeye karar ver, kararı gönder. */
export function ReviewPage({ userId }: { userId: string }) {
  const application = useApplication(userId)

  if (application.isPending) return <p className="page lead">Başvuru yükleniyor…</p>
  if (application.isError) {
    const message = application.error instanceof ApiError ? application.error.message : 'Başvuru yüklenemedi.'
    return (
      <div className="page">
        <BackLink />
        <ErrorNote>{message}</ErrorNote>
      </div>
    )
  }
  // Başka başvuruya geçilince kararlar sıfırlansın.
  return <Review key={userId} detail={application.data} />
}

function BackLink() {
  return (
    <a href={hrefFor({ name: 'queue' })} className="back-link">
      <ChevronLeftIcon size={16} /> Başvurulara dön
    </a>
  )
}

function Review({ detail }: { detail: ApplicationDetail }) {
  const [selected, setSelected] = useState(0)
  const [decisions, setDecisions] = useState<Decisions>({})
  const [tried, setTried] = useState(false)
  const decide = useDecision(detail.userId)
  const pending = pendingDocuments(detail.documents)
  const outcome = evaluate(pending, decisions)
  const editable = detail.underReview && !decide.isSuccess
  const now = useNow()

  const send = () => {
    setTried(true)
    if (outcome.ready) decide.mutate(toRequest(pending, decisions))
  }

  return (
    <div className="page page-wide">
      <BackLink />
      {decide.error ? <DecisionError error={decide.error} /> : null}
      <ReviewHeader detail={detail} decidedCount={pending.length - outcome.left} pendingCount={pending.length} now={now} />
      <div className="review-layout">
        <DocumentViewer documents={detail.documents} selected={selected} onSelect={setSelected} />
        <aside aria-label="Karar" className="decision-column">
          {detail.company ? <CompanyCard company={detail.company} /> : null}
          <section className="stack-sm">
            <h2 className="section-title">Belgeler</h2>
            {detail.documents.map((doc, i) => (
              <DecisionCard
                key={doc.id}
                document={doc}
                decision={decisions[doc.type]}
                expiry={expiryOf(doc, now)}
                selected={i === selected}
                editable={editable}
                showErrors={tried}
                onSelect={() => setSelected(i)}
                onChange={(next) => {
                  setSelected(i)
                  setDecisions((current) => ({ ...current, [doc.type]: next }))
                }}
              />
            ))}
          </section>
          {detail.history.length > 0 ? <History detail={detail} /> : null}
          <Footer detail={detail} outcome={outcome} result={decide.data} sending={decide.isPending} onSend={send} />
        </aside>
      </div>
    </div>
  )
}

function sentText(detail: ApplicationDetail, now: number): string {
  if (!detail.submittedAt) return ''
  const label = isResubmission(detail) ? 'Yeniden gönderildi' : 'Gönderildi'
  const wait = detail.underReview ? ` · ${formatWait(detail.submittedAt, now)} bekliyor` : ''
  return ` · ${label} ${formatDateTime(detail.submittedAt)}${wait}`
}

function ReviewHeader({ detail, decidedCount, pendingCount, now }: { detail: ApplicationDetail; decidedCount: number; pendingCount: number; now: number }) {
  const sent = sentText(detail, now)
  return (
    <div className="page-head">
      <div>
        <div className="title-row">
          <h1>{applicantName({ role: detail.role, fullName: detail.fullName, companyName: detail.company?.name })}</h1>
          <span className={`pill pill-${detail.role}`}>{ROLE_LABELS[detail.role]}</span>
          {isResubmission(detail) ? <span className="pill pill-info">Yeniden gönderim</span> : null}
        </div>
        <p className="lead">
          {detail.role === 'shipper' && detail.fullName ? `Yetkili: ${detail.fullName} · ` : ''}
          {formatPhone(detail.phone)}
          {sent}
        </p>
      </div>
      {detail.underReview ? (
        <span className="secondary">
          {decidedCount} / {pendingCount} belge için karar verildi
        </span>
      ) : null}
    </div>
  )
}

function CompanyCard({ company }: { company: NonNullable<ApplicationDetail['company']> }) {
  return (
    <section className="card stack-sm">
      <h2 className="section-title">Firma bilgileri</h2>
      <dl className="facts">
        <dt>Unvan</dt>
        <dd>
          <strong>{company.name}</strong>
        </dd>
        <dt>VKN</dt>
        <dd>
          <strong className="tabular">{company.taxNumber}</strong>{' '}
          {company.taxNumberValid ? (
            <span className="good-text">Kontrol hanesi geçerli</span>
          ) : (
            <span className="danger-text">Kontrol hanesi tutmuyor</span>
          )}
        </dd>
      </dl>
      <p className="secondary small">
        Levhadaki unvan ve VKN bu bilgilerle aynı olmalı. Uyuşmuyorsa vergi levhasını "Bilgiler uyuşmuyor" gerekçesiyle reddet.
      </p>
    </section>
  )
}

function History({ detail }: { detail: ApplicationDetail }) {
  return (
    <section className="card stack-sm">
      <h2 className="section-title">Karar geçmişi</h2>
      <ul className="history">
        {detail.history.map((h, i) => (
          <li key={i}>
            {formatDateTime(h.reviewedAt)} · {DOCUMENT_TITLES[h.type]} {h.approved ? 'onaylandı' : `reddedildi: "${h.reason}"`} (
            {maskPhone(h.adminPhone)})
          </li>
        ))}
      </ul>
    </section>
  )
}

function summaryOf(outcome: Outcome, name: string): { text: string; label: string } {
  if (outcome.left > 0) {
    return { text: `Karar vermek için ${outcome.left} belge kaldı. Her belgeyi onayla ya da gerekçeyle reddet.`, label: 'Kararı gönder' }
  }
  if (outcome.rejectCount === 0) {
    return { text: `Tüm belgeler onaylanınca hesap aktif olur; ${name} hemen iş almaya başlayabilir.`, label: 'Onayla ve hesabı aç' }
  }
  return {
    text: `Başvuru reddedilir. Onayladığın belgeler korunur; kullanıcı yalnızca reddedilen ${outcome.rejectCount} belgeyi yeniden yükler ve başvurusu tekrar sıraya girer.`,
    label: 'Reddet ve gerekçeleri gönder',
  }
}

type FooterProps = { detail: ApplicationDetail; outcome: Outcome; result: DecisionResult | undefined; sending: boolean; onSend: () => void }

function Footer({ detail, outcome, result, sending, onSend }: FooterProps) {
  const name = applicantName({ role: detail.role, fullName: detail.fullName, companyName: detail.company?.name })
  if (result) return <ResultBox result={result} name={name} currentId={detail.userId} />
  if (!detail.underReview) return <ClosedNote detail={detail} />
  const summary = summaryOf(outcome, name)
  return (
    <section className="submit-box">
      <p>{summary.text}</p>
      <button type="button" className="button-primary" disabled={outcome.left > 0 || sending} onClick={onSend}>
        {sending ? 'Gönderiliyor…' : summary.label}
      </button>
    </section>
  )
}

function ClosedNote({ detail }: { detail: ApplicationDetail }) {
  const text = detail.status === 'active' ? 'Bu başvuru onaylandı; hesap aktif.' : 'Bu başvuru şu an inceleme beklemiyor.'
  return <p className="secondary">{text}</p>
}

function ResultBox({ result, name, currentId }: { result: DecisionResult; name: string; currentId: string }) {
  const queue = useQueue()
  const next = queue.data?.find((a) => a.userId !== currentId)
  const approved = result.status === 'active'
  return (
    <section role="status" className={approved ? 'result result-good' : 'result result-bad'}>
      <strong>{approved ? `${name} artık aktif` : 'Başvuru reddedildi'}</strong>
      <span>
        {approved
          ? 'Hesap açıldı. Karar, senin numaranla kayıt altına alındı.'
          : 'Gerekçeler kullanıcının başvuru ekranında görünüyor. Belgeyi yeniden yüklediğinde başvuru bu listeye geri gelir.'}
      </span>
      <div className="row">
        {next ? (
          <a className="button-primary" href={hrefFor({ name: 'review', userId: next.userId })}>
            Sıradaki başvuru
          </a>
        ) : null}
        <a className="button-secondary" href={hrefFor({ name: 'queue' })}>
          Listeye dön
        </a>
      </div>
    </section>
  )
}

function DecisionError({ error }: { error: Error }) {
  const conflict = error instanceof ApiError && error.status === 409
  const message = error instanceof ApiError ? error.message : 'Karar gönderilemedi.'
  return (
    <div className="banner-error" role="alert">
      <span>{conflict ? `${message} Kararın kaydedilmedi.` : message}</span>
      {conflict ? <a href={hrefFor({ name: 'queue' })}>Listeye dön</a> : null}
    </div>
  )
}
