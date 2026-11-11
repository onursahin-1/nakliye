import { colors } from '@/ui/theme';

import type { JobStatus, RequestStatus } from './api';

type Badge = { label: string; color: string; background: string };

export const REQUEST_STATUS: Record<RequestStatus, Badge> = {
  pending: { label: 'Yanıt bekliyor', color: colors.accent, background: colors.accentSoft },
  accepted: { label: 'Onaylandı', color: colors.success, background: colors.successSoft },
  rejected: { label: 'Reddedildi', color: colors.dangerText, background: colors.dangerSoft },
  withdrawn: { label: 'Geri çekildi', color: colors.textSecondary, background: colors.surfaceRaised },
  expired: { label: 'Süresi doldu', color: colors.textSecondary, background: colors.surfaceRaised },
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
