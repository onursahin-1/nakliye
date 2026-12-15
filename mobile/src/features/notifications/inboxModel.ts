import { clock, dateTime, inTurkey, money } from '@/features/listings/format';
import type { Job } from '@/features/matching/api';
import { cityCode, whenText } from '@/features/home/homeModel';

import type { NotificationItem, NotificationKind } from './api';

/** Bildirim kutusunun sekmeleri (tasarım: Bildirimler). */
export type InboxTab = 'jobs' | 'market' | 'account';

export const TAB_LABELS: Record<InboxTab, string> = { jobs: 'İşlerim', market: 'Pazar', account: 'Hesap' };

/** Pazardaki yeni ilanlar "Pazar"a, hesap onayı "Hesap"a; talep, teklif, iş ve ödeme haberleri "İşlerim"e düşer. */
const MARKET: NotificationKind[] = ['listingMatch', 'returnLoadMatch'];
const ACCOUNT: NotificationKind[] = ['accountReviewed'];

export function tabOf(kind: string): InboxTab {
  if ((MARKET as string[]).includes(kind)) return 'market';
  if ((ACCOUNT as string[]).includes(kind)) return 'account';
  return 'jobs';
}

export function itemsOf(items: NotificationItem[], tab: InboxTab): NotificationItem[] {
  return items.filter((item) => tabOf(item.kind) === tab);
}

export function unreadOf(items: NotificationItem[], tab: InboxTab): number {
  return itemsOf(items, tab).filter((item) => !item.readAt).length;
}

/** "İşlerim"de aynı işin bildirimleri tek kartta toplanır; işi olmayanlar (talep, teklif) tek başına kalır. */
export type InboxEntry = { type: 'job'; jobId: string; items: NotificationItem[] } | { type: 'single'; item: NotificationItem };

/** Sıra: her kartın en yeni bildirimi; kart içinde de en yeni önce (sunucu sırası korunur). */
export function groupByJob(items: NotificationItem[]): InboxEntry[] {
  const entries: InboxEntry[] = [];
  const byJob = new Map<string, NotificationItem[]>();
  for (const item of items) {
    if (!item.jobId) {
      entries.push({ type: 'single', item });
      continue;
    }
    const group = byJob.get(item.jobId);
    if (group) {
      group.push(item);
    } else {
      const fresh = [item];
      byJob.set(item.jobId, fresh);
      entries.push({ type: 'job', jobId: item.jobId, items: fresh });
    }
  }
  return entries;
}

const WEEK = 6 * 86_400_000;

/** Bugünkü bildirimde yalnızca saat ("10:42"), son hafta günüyle ("Dün 18:30", "Cum 07:00"), daha eskisi tarihle ("21 Kas 14:05"). */
export function timeText(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const sameDay = inTurkey(date).toISOString().slice(0, 10) === inTurkey(now).toISOString().slice(0, 10);
  if (sameDay) return clock(date);
  return now.getTime() - date.getTime() < WEEK ? whenText(iso, now) : dateTime(iso);
}

export type JobStub = { kicker: string; value: string; tone: 'accent' | 'success' | 'muted' };

/** Kartın sağındaki koçan: sıradaki an (yükleme/teslim), ödeme ya da işin durumu. */
export function jobStub(job: Job, role: 'driver' | 'shipper', now: Date = new Date()): JobStub {
  switch (job.status) {
    case 'matched':
      return { kicker: 'YÜKLEME', value: whenText(job.pickup.from, now), tone: 'accent' };
    case 'loaded':
    case 'inTransit':
      return { kicker: 'TESLİM', value: whenText(job.delivery.from, now), tone: 'accent' };
    case 'delivered':
      return { kicker: 'TESLİM', value: 'Onay bekliyor', tone: 'accent' };
    case 'completed':
      return { kicker: role === 'driver' ? 'ÖDENDİ' : 'TAMAMLANDI', value: money(role === 'driver' ? job.driverPayout : job.freight), tone: 'success' };
    case 'disputed':
      return { kicker: 'DURUM', value: 'İtirazda', tone: 'muted' };
    default:
      return { kicker: 'DURUM', value: 'İptal', tone: 'muted' };
  }
}

/** Biletin alt satırı "22 t · Kaya Lojistik": ağırlık ve karşı taraf (ilçeler kodların altında). */
export function jobLine(job: Job, role: 'driver' | 'shipper'): string {
  const other = role === 'driver' ? job.shipper.name : job.driver.name;
  return `${String(job.weightTons).replace('.', ',')} t · ${other}`;
}

export function jobCodes(job: Job): { from: string; to: string } {
  return { from: cityCode(job.pickup.province), to: cityCode(job.delivery.province) };
}

/** Puanlama zamanı gelmiş (iş tamamlandı, kartta puanla bildirimi ya da ödeme haberi var). */
export function asksForRating(job: Job, items: NotificationItem[]): boolean {
  return job.status === 'completed' && items.some((item) => item.kind === 'ratingDue' || item.kind === 'paymentReleased');
}

/** Yazışma ve "Yanıtla" yalnızca süren işte. */
export function canReply(job: Job): boolean {
  return !['completed', 'cancelled'].includes(job.status);
}

export type MarketTeaser = { from: string; to: string; price: string | null } | null;

/**
 * "Sana uygun yeni yük: Samsun → İstanbul" ve gövdedeki "navlun 18.900 TL" küçük ilan kartına çevrilir
 * (sunucu: Notifier.ListingMatch / ReturnLoadMatch). Biçim tutmazsa null: kart başlığı olduğu gibi gösterir.
 */
export function marketTeaser(item: NotificationItem): MarketTeaser {
  const colon = item.title.indexOf(':');
  const [from, to, ...rest] = item.title.slice(colon + 1).split('→');
  if (colon < 0 || !from?.trim() || !to?.trim() || rest.length > 0) return null;
  const price = /navlun ([\d.]{1,12}(?:,\d{1,2})?) TL/i.exec(item.body);
  return { from: cityCode(from), to: cityCode(to), price: price ? `₺${price[1]}` : null };
}
