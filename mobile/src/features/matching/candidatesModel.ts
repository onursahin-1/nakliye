import type { Candidate } from './api';

/**
 * "Gelişme": şoförün gönderdiği bekleyen talep (onaylanabilir) ya da işverenin gönderdiği, yanıt bekleyen teklif.
 * Diğerleri "Boş ve uygun" listesinde puana göre (puansızlar sonda) sıralanır.
 */
export function splitCandidates(candidates: Candidate[]): { news: Candidate[]; free: Candidate[] } {
  const news = candidates.filter((c) => c.requestStatus === 'pending');
  const free = candidates
    .filter((c) => c.requestStatus !== 'pending')
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.ratingCount - a.ratingCount);
  return { news, free };
}

/** Teklifin geçerlilik süresi (UC-10: 2 saat); geri sayım halkası bunun oranını gösterir. */
export const OFFER_HOURS = 2;

/** Geri sayım "1:52" (saat:dakika) ve halkanın dolu oranı. Süre geçtiyse "0:00", oran 0. */
export function countdown(expiresAt: string, now: Date = new Date()): { text: string; fraction: number } {
  const minutes = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 60_000));
  const text = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  return { text, fraction: Math.min(1, minutes / (OFFER_HOURS * 60)) };
}
