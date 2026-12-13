import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { ApplicationDetail, DecisionResult, ReviewKind } from '../../api/types'
import { hrefFor } from '../../app/router'
import { useNow } from '../../app/useNow'
import { formatPhone, maskPhone } from '../../auth/authApi'
import { ErrorNote } from '../../ui/ErrorNote'
import { ChevronLeftIcon } from '../../ui/icons'
import { initials } from '../../ui/initials'
import { PageHero } from '../../ui/PageHero'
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
  // Gönderilen kararın özeti: başvuru yeniden okununca bekleyen belge kalmadığı için o anki hâli saklanır.
  const [sentOutcome, setSentOutcome] = useState<Outcome | null>(null)
  const decide = useDecision(detail.userId)
  const pending = pendingDocuments(detail.documents)
  const outcome = evaluate(pending, decisions)
  const editable = detail.underReview && !decide.isSuccess
  const now = useNow()

  const send = () => {
    setTried(true)
    if (!outcome.ready) return
    setSentOutcome(outcome)
    decide.mutate(toRequest(pending, decisions))
  }

  return (
    <div className="page page-wide">
      <ReviewHeader detail={detail} decidedCount={pending.length - outcome.left} pendingCount={pending.length} now={now} />
      {decide.error ? <DecisionError error={decide.error} /> : null}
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
          <Footer detail={detail} outcome={sentOutcome ?? outcome} result={decide.data} sending={decide.isPending} onSend={send} />
        </aside>
      </div>
    </div>
  )
}

function sentText(detail: ApplicationDetail, now: number): string {
  if (!detail.submittedAt) return ''
  const label = detail.kind === 'documentUpdate' ? 'Belge yüklendi' : isResubmission(detail) ? 'Yeniden gönderildi' : 'Gönderildi'
  const wait = detail.underReview ? ` · ${formatWait(detail.submittedAt, now)} bekliyor` : ''
  return ` · ${label} ${formatDateTime(detail.submittedAt)}${wait}`
}

type HeaderProps = { detail: ApplicationDetail; decidedCount: number; pendingCount: number; now: number }

/** Koyu başlık: başvuranın adı, rolü, iletişim; sağda kaç belgeye karar verildiği ve bekleme süresi bilet koçanında. */
function ReviewHeader({ detail, decidedCount, pendingCount, now }: HeaderProps) {
  const name = applicantName({ role: detail.role, fullName: detail.fullName, companyName: detail.company?.name })
  return (
    <PageHero
      back={{ href: hrefFor({ name: 'queue' }), label: 'Başvurulara dön' }}
      avatar={initials(name)}
      title={name}
      lead={
        <>
          {detail.role === 'shipper' && detail.fullName ? `Yetkili: ${detail.fullName} · ` : ''}
          {formatPhone(detail.phone)}
          {sentText(detail, now)}
        </>
      }
      actions={
        <>
          <span className={`pill pill-${detail.role}`}>{ROLE_LABELS[detail.role]}</span>
          {isResubmission(detail) ? <span className="pill pill-info">Yeniden gönderim</span> : null}
          {detail.kind === 'documentUpdate' ? <span className="pill pill-info">Belge güncelleme</span> : null}
          {detail.underReview ? (
            <span className="hero-ticket">
              <span className="hero-ticket-main">
                <span className="stub-kicker">Belge</span>
                <span>
                  {decidedCount} / {pendingCount} belge için karar verildi
                </span>
              </span>
              {detail.submittedAt ? (
                <span className="hero-ticket-stub">
                  <span className="stub-kicker">Bekliyor</span>
                  <span className="stub-value">{formatWait(detail.submittedAt, now)}</span>
                </span>
              ) : null}
            </span>
          ) : null}
        </>
      }
    />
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

function updateSummary(outcome: Outcome): { text: string; label: string } {
  if (outcome.rejectCount === 0) {
    return { text: 'Onaylanan belge hemen geçerli olur. Hesap zaten açık; durumu değişmez.', label: 'Belgeyi onayla' }
  }
  return { text: 'Belge reddedilir; hesap açık kalır. Kullanıcı belgeyi yeniden yükleyince bu listeye döner.', label: 'Reddet ve gerekçeyi gönder' }
}

function summaryOf(outcome: Outcome, name: string, kind: ReviewKind): { text: string; label: string } {
  if (outcome.left > 0) {
    return { text: `Karar vermek için ${outcome.left} belge kaldı. Her belgeyi onayla ya da gerekçeyle reddet.`, label: 'Kararı gönder' }
  }
  if (kind === 'documentUpdate') return updateSummary(outcome)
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
  if (result) return <ResultBox texts={resultTexts(detail.kind, result, outcome, name)} currentId={detail.userId} />
  if (!detail.underReview) return <ClosedNote detail={detail} />
  const summary = summaryOf(outcome, name, detail.kind)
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

type ResultTexts = { good: boolean; title: string; body: string }

function resultTexts(kind: ReviewKind, result: DecisionResult, outcome: Outcome, name: string): ResultTexts {
  if (kind === 'documentUpdate') {
    const approved = outcome.rejectCount === 0
    return {
      good: approved,
      title: approved ? 'Belge onaylandı' : 'Belge reddedildi',
      body: approved ? 'Belge hemen geçerli; hesap açık kalır.' : 'Gerekçe kullanıcıya iletildi; hesap açık kalır.',
    }
  }
  const approved = result.status === 'active'
  return {
    good: approved,
    title: approved ? `${name} artık aktif` : 'Başvuru reddedildi',
    body: approved
      ? 'Hesap açıldı. Karar, senin numaranla kayıt altına alındı.'
      : 'Gerekçeler kullanıcının başvuru ekranında görünüyor. Belgeyi yeniden yüklediğinde başvuru bu listeye geri gelir.',
  }
}

function ResultBox({ texts, currentId }: { texts: ResultTexts; currentId: string }) {
  const queue = useQueue()
  const next = queue.data?.find((a) => a.userId !== currentId)
  return (
    <section role="status" className={texts.good ? 'result result-good' : 'result result-bad'}>
      <strong>{texts.title}</strong>
      <span>{texts.body}</span>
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
