import type { DocumentSlot, DocumentType } from './api';
import { fromIsoDate, isNotPast } from './dates';

/** Cüzdandaki kartın kısa adı. */
export const WALLET_NAMES: Record<DocumentType, string> = {
  driverLicense: 'Ehliyet',
  src: 'SRC belgesi',
  adr: 'ADR belgesi',
  taxCertificate: 'Vergi levhası',
};

/** Açılışta öne gelen kart: ilk yüklenebilir belge, yoksa ilki. */
export function initialSelection(slots: DocumentSlot[]): DocumentType | null {
  return (slots.find((slot) => slot.canUpload) ?? slots[0])?.type ?? null;
}

/** Seçili kart en sonda (en üstte) çizilir; diğerleri sırasını korur. */
export function stackOrder(slots: DocumentSlot[], selected: DocumentType | null): DocumentSlot[] {
  const front = slots.find((slot) => slot.type === selected);
  return front ? [...slots.filter((slot) => slot !== front), front] : slots;
}

export type Validity = { text: string; fill: number; tone: 'ok' | 'soon' | 'expired' | 'none' };

const DAY = 86_400_000;
/** Çubuğun dolu sayıldığı süre: beş yıl. */
const FULL_DAYS = 5 * 365;

function remainingText(days: number): string {
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  if (years > 0) return months > 0 ? `${years} yıl ${months} ay kaldı` : `${years} yıl kaldı`;
  if (months > 0) return `${months} ay kaldı`;
  return `${Math.max(days, 0)} gün kaldı`;
}

/** Geçerlilik çubuğu: kalan süre, bitiş tarihi ve doluluk. */
export function validityOf(slot: DocumentSlot, today: Date = new Date()): Validity {
  const current = slot.current;
  if (!current || current.status === 'rejected') {
    return { text: slot.required ? 'yüklenince başlar' : 'yok', fill: 0, tone: 'none' };
  }
  if (!current.validUntil) return { text: current.status === 'pending' ? 'inceleniyor · süresiz' : 'süresiz', fill: 1, tone: 'ok' };
  if (!isNotPast(current.validUntil, today)) return { text: `süresi doldu · ${fromIsoDate(current.validUntil)}`, fill: 1, tone: 'expired' };
  const days = Math.ceil((new Date(`${current.validUntil}T23:59:59Z`).getTime() - today.getTime()) / DAY);
  const prefix = current.status === 'pending' ? 'inceleniyor · ' : '';
  return {
    text: `${prefix}${remainingText(days)} · ${fromIsoDate(current.validUntil)}`,
    fill: Math.min(1, Math.max(0.04, days / FULL_DAYS)),
    tone: days <= 90 ? 'soon' : 'ok',
  };
}
