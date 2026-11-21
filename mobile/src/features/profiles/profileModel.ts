import type { DocumentType } from '@/features/onboarding/api';

export const BADGE_LABELS: Record<DocumentType, string> = {
  driverLicense: 'Ehliyet doğrulandı',
  src: 'SRC doğrulandı',
  adr: 'ADR doğrulandı',
  taxCertificate: 'Vergi levhası doğrulandı',
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** "Üyelik: Ekim 2026" (Türkiye saatiyle). */
export function memberSinceText(iso: string): string {
  const date = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `Üyelik: ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export type StarFilter = 'all' | 1 | 2 | 3 | 4 | 5;

export const STAR_FILTERS: { value: StarFilter; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 5, label: '5 ★' },
  { value: 4, label: '4 ★' },
  { value: 3, label: '3 ★' },
  { value: 2, label: '2 ★' },
  { value: 1, label: '1 ★' },
];

/** UC-15 adım 5: yorumları puana göre süzer; sıra (en yeni önce) korunur. */
export function filterComments<T extends { overall: number }>(comments: T[], filter: StarFilter): T[] {
  return filter === 'all' ? comments : comments.filter((c) => c.overall === filter);
}
