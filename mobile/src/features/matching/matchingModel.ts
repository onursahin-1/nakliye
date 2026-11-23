import { colors } from '@/ui/theme';

import { money } from '@/features/listings/format';

import type { Dispute, DisputeDecision, DisputeReason, JobStatus, RequestStatus } from './api';

type Badge = { label: string; color: string; background: string };

export const REQUEST_STATUS: Record<RequestStatus, Badge> = {
  pending: { label: 'Yanıt bekliyor', color: colors.accent, background: colors.accentSoft },
  accepted: { label: 'Onaylandı', color: colors.success, background: colors.successSoft },
  rejected: { label: 'Reddedildi', color: colors.dangerText, background: colors.dangerSoft },
  withdrawn: { label: 'Geri çekildi', color: colors.textSecondary, background: colors.surfaceRaised },
  expired: { label: 'Süresi doldu', color: colors.textSecondary, background: colors.surfaceRaised },
  superseded: { label: 'İlan değişti', color: colors.accent, background: colors.accentSoft },
  listingCancelled: { label: 'İlan iptal edildi', color: colors.textSecondary, background: colors.surfaceRaised },
};

export const JOB_STATUS: Record<JobStatus, string> = {
  matched: 'Eşleşti',
  loaded: 'Yüklendi',
  inTransit: 'Yolda',
  delivered: 'Teslim edildi',
  completed: 'Tamamlandı',
  disputed: 'İtirazda',
  cancelled: 'İptal edildi',
};

/** Talebin düşmesine kalan süre: "1 sa 20 dk kaldı", "12 dk kaldı". */
export function remainingText(expiresAt: string, now: Date = new Date()): string {
  const minutes = Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return 'Süresi doldu';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} dk kaldı`;
  return rest === 0 ? `${hours} sa kaldı` : `${hours} sa ${rest} dk kaldı`;
}

/** +905321234567 → +90 532 123 45 67 */
export function phoneText(phone: string): string {
  const match = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return match ? `+90 ${match[1]} ${match[2]} ${match[3]} ${match[4]}` : phone;
}

export const DISPUTE_REASON: Record<DisputeReason, string> = {
  missingOrDamaged: 'Eksik ya da hasarlı',
  delay: 'Gecikme',
  paymentDisagreement: 'Ücret anlaşmazlığı',
  other: 'Diğer',
};

export const DISPUTE_DECISION: Record<DisputeDecision, string> = {
  fullPaymentToDriver: 'Ödemenin tamamı şoföre',
  partialPayment: 'Kısmi ödeme',
  refundToShipper: 'Navlun işverene iade',
};

/** UC-14 sonucu: "Kısmi ödeme · şoföre ₺10.000, işverene iade ₺7.945". Açık itirazda null. */
export function disputeResultText(dispute: Dispute): string | null {
  if (dispute.status === 'withdrawn') return 'İtiraz geri çekildi; ödeme şoföre aktarıldı.';
  if (dispute.status !== 'resolved' || !dispute.decision) return null;
  const parts = [`şoföre ${money(dispute.driverAmount ?? 0)}`];
  if ((dispute.shipperRefund ?? 0) > 0) parts.push(`işverene iade ${money(dispute.shipperRefund ?? 0)}`);
  return `${DISPUTE_DECISION[dispute.decision]} · ${parts.join(', ')}`;
}

/** İş ekranındaki üst bilgi: tamamlanan işte paranın kime gittiği itiraz kararına göre değişir. */
export function moneyBannerText(status: JobStatus, dispute: Dispute | null): string {
  if (status === 'disputed') return 'Ödeme yönetici kararına kadar emanette.';
  if (status !== 'completed') return 'Navlun emanette. Teslim onaylanınca şoföre aktarılır.';
  return (dispute ? disputeResultText(dispute) : null) ?? 'Ödeme şoföre aktarıldı.';
}
