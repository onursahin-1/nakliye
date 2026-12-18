import type { DocumentType } from '@/features/onboarding/api';
import { withSuffix } from '@/ui/turkishSuffix';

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

/** Şoför kartındaki kısa rozetler. */
export const BADGE_SHORT: Record<DocumentType, string> = {
  driverLicense: 'EHLİYET',
  src: 'SRC',
  adr: 'ADR',
  taxCertificate: 'VERGİ LEVHASI',
};

const turkey = (iso: string) => new Date(new Date(iso).getTime() + 3 * 3_600_000);

/** "Ekim 2026'dan beri üye" */
export function memberSinceLine(iso: string): string {
  const date = turkey(iso);
  return `${withSuffix(`${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`, 'ablative')} beri üye`;
}

/** Üyelik süresi: "9 ay", "2 yıl", ilk ayda "yeni". */
export function memberDuration(iso: string, now: Date = new Date()): string {
  const from = turkey(iso);
  const to = turkey(now.toISOString());
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() - (to.getUTCDate() < from.getUTCDate() ? 1 : 0);
  if (months < 1) return 'yeni';
  return months < 12 ? `${months} ay` : `${Math.floor(months / 12)} yıl`;
}

/** "Kuzey Lojistik" → "KL", "Test Şoför" → "TŞ" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toLocaleUpperCase('tr-TR'))
    .join('');
}
