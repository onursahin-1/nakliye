import type { NotificationKind } from './api';

/** Bildirime dokununca açılacak ekran. */
export type NotificationTarget =
  | { pathname: '/is/[id]' | '/mesajlar/[id]' | '/donus/[id]' | '/pazar/[id]' | '/ilan/[id]'; params: { id: string } }
  | '/taleplerim'
  | '/basvuru';

type Rule =
  | { by: 'job'; pathname: '/is/[id]' | '/mesajlar/[id]' | '/donus/[id]' }
  | { by: 'listing'; pathname: '/pazar/[id]' | '/ilan/[id]' }
  | { by: 'none'; href: '/taleplerim' | '/basvuru' };

const JOB: Rule = { by: 'job', pathname: '/is/[id]' };
const MY_REQUESTS: Rule = { by: 'none', href: '/taleplerim' };

const RULES: Record<NotificationKind, Rule> = {
  // Şoför: uygun ilan pazardaki ilan detayında açılır; talep ve teklif durumları "Taleplerim"de.
  listingMatch: { by: 'listing', pathname: '/pazar/[id]' },
  // UC-11 1a: dönüş yükü bildirimi doğrudan o işin öneri listesini açar.
  returnLoadMatch: { by: 'job', pathname: '/donus/[id]' },
  offerReceived: MY_REQUESTS,
  requestClosed: MY_REQUESTS,
  listingRevised: MY_REQUESTS,
  listingCancelled: MY_REQUESTS,
  // İşveren: kendi ilanının talepleri.
  requestReceived: { by: 'listing', pathname: '/ilan/[id]' },
  offerDeclined: { by: 'listing', pathname: '/ilan/[id]' },
  // İki taraf: iş ekranı ve yazışma.
  matched: JOB,
  jobProgress: JOB,
  paymentReleased: JOB,
  ratingDue: JOB,
  disputeOpened: JOB,
  disputeAnswered: JOB,
  disputeDecided: JOB,
  messageReceived: { by: 'job', pathname: '/mesajlar/[id]' },
  accountReviewed: { by: 'none', href: '/basvuru' },
};

/** Bilinmeyen tür ya da eksik kimlikte null: uygulama bildirim kutusunu açar. */
export function notificationTarget(kind: string, jobId?: string | null, listingId?: string | null): NotificationTarget | null {
  const rule = (RULES as Record<string, Rule | undefined>)[kind];
  if (!rule) return null;
  if (rule.by === 'none') return rule.href;
  const targetId = rule.by === 'job' ? jobId : listingId;
  return targetId ? { pathname: rule.pathname, params: { id: targetId } } : null;
}

/** Anlık bildirimin "data" alanı (sunucu: PushDispatcher). */
export function targetOfPushData(data: Record<string, unknown> | undefined): NotificationTarget | null {
  const text = (key: string) => (typeof data?.[key] === 'string' ? (data[key] as string) : null);
  const kind = text('kind');
  return kind ? notificationTarget(kind, text('jobId'), text('listingId')) : null;
}
