import type { DocumentSlot, DocumentType } from './api';
import { isNotPast } from './dates';

/** Belgelerim ekranındaki kısa adlar (tasarım: Belgelerim). */
export const DOCUMENT_SHORT: Record<DocumentType, { name: string; kicker: string; yours: string; hint: string }> = {
  driverLicense: { name: 'Sürücü belgesi', kicker: 'EHLİYET', yours: 'Sürücü belgen', hint: 'C veya CE sınıfı, ön ve arka yüz.' },
  src: { name: 'SRC belgesi', kicker: 'SRC', yours: 'SRC belgen', hint: 'Yurt içi eşya taşımacılığı (SRC 4).' },
  adr: { name: 'ADR belgesi', kicker: 'ADR', yours: 'ADR belgen', hint: 'Yüklersen tehlikeli madde ilanları da sana açılır.' },
  taxCertificate: { name: 'Vergi levhası', kicker: 'VERGİ LEVHASI', yours: 'Vergi levhan', hint: 'Son yılın levhası, PDF veya fotoğraf.' },
};

export type SlotState = 'approved' | 'pending' | 'rejected' | 'expired' | 'missing';

export function slotState(slot: DocumentSlot, today: Date = new Date()): SlotState {
  const current = slot.current;
  if (!current) return 'missing';
  if (current.status === 'rejected') return 'rejected';
  if (current.status === 'pending') return 'pending';
  return current.validUntil && !isNotPast(current.validUntil, today) ? 'expired' : 'approved';
}

/**
 * Koyu üst alanda öne çıkarılan belge: önce reddedilen, sonra süresi dolan, sonra eksik zorunlu belge.
 * Yüklenemeyen (incelemedeki, geçerli) belge öne çıkmaz; hepsi yolundaysa null.
 */
export function focusSlot(slots: DocumentSlot[], today: Date = new Date()): DocumentSlot | null {
  const uploadable = slots.filter((slot) => slot.canUpload);
  const order: SlotState[] = ['rejected', 'expired'];
  for (const state of order) {
    const found = uploadable.find((slot) => slotState(slot, today) === state);
    if (found) return found;
  }
  return uploadable.find((slot) => slot.required && slotState(slot, today) === 'missing') ?? null;
}

/** "SRC belgen yeniden yüklenmeli" gibi başlık. */
export function focusTitle(slot: DocumentSlot, today: Date = new Date()): string {
  const yours = DOCUMENT_SHORT[slot.type].yours;
  switch (slotState(slot, today)) {
    case 'rejected':
      return `${yours} yeniden yüklenmeli`;
    case 'expired':
      return `${yours} yenilenmeli`;
    default:
      return `${DOCUMENT_SHORT[slot.type].name} yükle`;
  }
}

const DAY = 86_400_000;
/** Geçerlilik çubuğunun tam dolduğu süre (beş yıl). */
const FULL_BAR_DAYS = 5 * 365;

function utcDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function todayUtc(today: Date): number {
  return Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
}

/** "4 yıl 9 ay geçerli", "3 ay geçerli", "12 gün geçerli"; geçmişse "Süresi doldu". */
export function remainingText(validUntil: string, today: Date = new Date()): string {
  const days = Math.round((utcDay(validUntil) - todayUtc(today)) / DAY);
  if (days < 0) return 'Süresi doldu';
  const months = Math.floor(days / 30.44);
  if (months === 0) return `${days} gün geçerli`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${months} ay geçerli`;
  return rest === 0 ? `${years} yıl geçerli` : `${years} yıl ${rest} ay geçerli`;
}

/** Geçerlilik çubuğunun doluluğu (0–1): beş yıl ve üstü dolu. */
export function remainingFraction(validUntil: string, today: Date = new Date()): number {
  const days = (utcDay(validUntil) - todayUtc(today)) / DAY;
  return Math.max(0, Math.min(1, days / FULL_BAR_DAYS));
}

/** Üç adım: fotoğraf, tarih (sorulan belgede), gönder. Şu anki adım 1'den başlar. */
export function uploadStep(filesOk: boolean, dateOk: boolean): 1 | 2 | 3 {
  if (!filesOk) return 1;
  return dateOk ? 3 : 2;
}
