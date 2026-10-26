import type { ApplicationDetail, DecisionItem, DocumentType, ReviewDocument } from '../../api/types'
import { daysUntil } from './format'
import { REJECTION_REASONS, type ReasonId } from './texts'

/** Sunucudaki alt sınırla aynı: gerekçe kullanıcıya neyi düzelteceğini anlatmalı. */
export const MIN_REASON_LENGTH = 5

export type DocDecision = { choice: 'approve' | 'reject' | null; reasonId: ReasonId | null; note: string }

export type Decisions = Partial<Record<DocumentType, DocDecision>>

export const emptyDecision: DocDecision = { choice: null, reasonId: null, note: '' }

export const decisionActions = {
  choose: (d: DocDecision, choice: 'approve' | 'reject'): DocDecision => ({ ...d, choice }),
  pickReason: (d: DocDecision, reasonId: ReasonId): DocDecision => ({
    ...d,
    reasonId,
    note: REJECTION_REASONS.find((r) => r.id === reasonId)?.text ?? '',
  }),
  setNote: (d: DocDecision, note: string): DocDecision => ({ ...d, note }),
}

export type Outcome = {
  /** Karar verilmemiş belge sayısı. */
  left: number
  rejectCount: number
  /** Reddedilip gerekçesi eksik kalan belgeler. */
  missingNotes: DocumentType[]
  /** Gönderilebilir mi (her belgeye karar verildi, gerekçeler tamam). */
  ready: boolean
}

export function pendingDocuments(documents: ReviewDocument[]): ReviewDocument[] {
  return documents.filter((d) => d.status === 'pending')
}

export function evaluate(pending: ReviewDocument[], decisions: Decisions): Outcome {
  const choices = pending.map((doc) => ({ type: doc.type, decision: decisions[doc.type] ?? emptyDecision }))
  const left = choices.filter((c) => c.decision.choice === null).length
  const rejected = choices.filter((c) => c.decision.choice === 'reject')
  const missingNotes = rejected.filter((c) => c.decision.note.trim().length < MIN_REASON_LENGTH).map((c) => c.type)
  return { left, rejectCount: rejected.length, missingNotes, ready: pending.length > 0 && left === 0 && missingNotes.length === 0 }
}

export function toRequest(pending: ReviewDocument[], decisions: Decisions): DecisionItem[] {
  return pending.map((doc) => {
    const decision = decisions[doc.type] ?? emptyDecision
    const approve = decision.choice === 'approve'
    return { type: doc.type, approve, reason: approve ? null : decision.note.trim() }
  })
}

export type Expiry = { expired: boolean; warning: string | null }

/** Süresi dolmuş belge onaylanamaz; 90 günden az kalmışsa yöneticiye hatırlatılır. */
export function expiryOf(doc: ReviewDocument, now: number): Expiry {
  if (!doc.validUntil) return { expired: false, warning: null }
  const days = daysUntil(doc.validUntil, now)
  if (days < 0) return { expired: true, warning: 'Süresi dolmuş: onaylanamaz, gerekçeyle reddet.' }
  if (days <= 90) return { expired: false, warning: `Süresinin dolmasına ${days} gün var.` }
  return { expired: false, warning: null }
}

/** Bu gönderimden önce verilmiş karar varsa başvuru düzeltilip yeniden gönderilmiştir. */
export function isResubmission(detail: ApplicationDetail): boolean {
  const submittedAt = detail.submittedAt
  if (submittedAt === null || detail.kind === 'documentUpdate') return false
  const sent = new Date(submittedAt).getTime()
  return detail.history.some((h) => new Date(h.reviewedAt).getTime() < sent)
}
