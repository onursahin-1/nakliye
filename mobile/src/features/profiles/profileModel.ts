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

/**
 * Yıldız dağılımı [1★, 2★, 3★, 4★, 5★]. Sunucu göndermediyse (eski sürüm) yorumlardan sayılır; o zaman yorumsuz
 * puanlar eksik kalır.
 */
export function distributionOf(ratings: { distribution?: number[]; comments: { overall: number }[] }): number[] {
  if (ratings.distribution && ratings.distribution.length === 5) return ratings.distribution;
  return [1, 2, 3, 4, 5].map((stars) => ratings.comments.filter((c) => c.overall === stars).length);
}

/** Üyelik süresi: "9 ay", "2 yıl", ilk ay "Yeni". */
export function membershipText(iso: string, now: Date = new Date()): string {
  const since = new Date(iso);
  const months = (now.getUTCFullYear() - since.getUTCFullYear()) * 12 + now.getUTCMonth() - since.getUTCMonth() - (now.getUTCDate() < since.getUTCDate() ? 1 : 0);
  if (months < 1) return 'Yeni';
  if (months < 12) return `${months} ay`;
  return `${Math.floor(months / 12)} yıl`;
}

/** "3 gün önce", "2 hafta önce", "4 ay önce"; bugünse "Bugün". */
export function agoText(iso: string, now: Date = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'Bugün';
  if (days < 7) return `${days} gün önce`;
  if (days < 30) return `${Math.floor(days / 7)} hafta önce`;
  if (days < 365) return `${Math.floor(days / 30)} ay önce`;
  return `${Math.floor(days / 365)} yıl önce`;
}
