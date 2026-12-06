import { clock, inTurkey } from '@/features/listings/format';
import type { Job, JobStatus } from '@/features/matching/api';

/** Ana ekrandaki "aktif iş" kartında gösterilen, henüz bitmemiş işler. */
const ACTIVE: JobStatus[] = ['matched', 'loaded', 'inTransit', 'delivered', 'disputed'];

/** Kartın üst satırı ve ilerleme çubuğundaki kamyonun yeri (0–1). */
export const JOB_STAGE: Record<JobStatus, { label: string; progress: number }> = {
  matched: { label: 'Yüklemeye gidiyor', progress: 0.08 },
  loaded: { label: 'Yüklendi', progress: 0.3 },
  inTransit: { label: 'Yolda', progress: 0.6 },
  delivered: { label: 'Teslim edildi · onay bekliyor', progress: 1 },
  disputed: { label: 'İtirazda', progress: 1 },
  completed: { label: 'Tamamlandı', progress: 1 },
  cancelled: { label: 'İptal edildi', progress: 0 },
};

/** Birden çok aktif iş varsa en son hareket gören gösterilir. */
export function activeJobOf(jobs: Job[] | undefined): Job | null {
  const active = (jobs ?? []).filter((job) => ACTIVE.includes(job.status));
  active.sort((a, b) => b.statusChangedAt.localeCompare(a.statusChangedAt));
  return active[0] ?? null;
}

/** "Mehmet Aydın" → "Mehmet"; ad yoksa null. */
export function firstName(fullName: string | null): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/** "Mehmet Aydın" → "MA"; ad yoksa rolün ilk harfi. */
export function initials(fullName: string | null, fallback: string): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return upper(fallback.charAt(0));
  return upper(parts.length === 1 ? parts[0].charAt(0) : parts[0].charAt(0) + parts[parts.length - 1].charAt(0));
}

/** Türkçe büyük harf (Hermes'te her yerel ayar olmadığı için i/ı elle çevrilir). */
export function upper(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/** Bilet kartındaki üç harfli şehir kodu: "Bursa" → "BUR", "İnegöl" → "İNE". */
export function cityCode(name: string): string {
  return upper(name.trim().slice(0, 3));
}

/** "Bugün 14:00", "Yarın 08:00", daha sonrası "Cum 07:00" (Türkiye saatiyle). */
export function whenText(iso: string, now: Date = new Date()): string {
  const day = (d: Date) => {
    const t = inTurkey(d);
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  };
  const date = new Date(iso);
  const diff = Math.round((day(date) - day(now)) / 86_400_000);
  const time = clock(date);
  if (diff === 0) return `Bugün ${time}`;
  if (diff === 1) return `Yarın ${time}`;
  if (diff === -1) return `Dün ${time}`;
  const names = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  return `${names[inTurkey(date).getUTCDay()]} ${time}`;
}

/** Bu hafta (Türkiye saatiyle pazartesiden beri) tamamlanan işlerin şoföre geçen toplamı ve sayısı. */
export function weekSummary(jobs: Job[] | undefined, now: Date = new Date()): { earnings: number; completed: number } {
  const t = inTurkey(now);
  const sinceMonday = (t.getUTCDay() + 6) % 7;
  const mondayTurkey = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - sinceMonday);
  const start = mondayTurkey - (inTurkey(now).getTime() - now.getTime());
  let earnings = 0;
  let completed = 0;
  for (const job of jobs ?? []) {
    if (job.status !== 'completed') continue;
    completed += 1;
    if (new Date(job.statusChangedAt).getTime() >= start) earnings += job.driverPayout;
  }
  return { earnings, completed };
}

/** Ekranın en üstündeki selam satırı. */
export function greeting(name: string | null): string {
  return name ? `Hoş geldin, ${name}` : 'Hoş geldin';
}
