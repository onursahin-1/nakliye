/**
 * Geçerlilik tarihi kullanıcıya GG.AA.YYYY olarak gösterilir, API'ye yyyy-MM-dd gider.
 * Tarih seçici yerine maskeli metin kutusu: Expo Go'da ek modül gerektirmez, rakam klavyesiyle hızlı girilir.
 */

/** "12082031" → "12.08.2031" (yazarken noktaları kendisi ekler) */
export function maskDate(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join('.');
}

/** "12.08.2031" → "2031-08-12"; geçersiz takvim günü (31.02) veya eksik yazım → null */
export function toIsoDate(display: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(display);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const date = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  const valid = date.getUTCFullYear() === Number(yyyy) && date.getUTCMonth() === Number(mm) - 1 && date.getUTCDate() === Number(dd);
  return valid ? `${yyyy}-${mm}-${dd}` : null;
}

/** "2031-08-12" → "12.08.2031" */
export function fromIsoDate(iso: string): string {
  const [yyyy, mm, dd] = iso.split('-');
  return `${dd}.${mm}.${yyyy}`;
}

/** "2026-10-25T10:00:00Z" → "25.10.2026" (cihazın yerel günü) */
export function formatDay(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

/** Bugün veya sonrası mı? (yerel gün) */
export function isNotPast(iso: string, today: Date = new Date()): boolean {
  const local = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return iso >= local;
}

/** Yıl iki haneli yazıldıysa (12.08.31) dört haneye tamamlar: 12.08.2031. Belge tarihleri hep 2000'li yıllardadır. */
export function completeYear(display: string): string {
  const match = /^(\d{2})\.(\d{2})\.(\d{2})$/.exec(display);
  return match ? `${match[1]}.${match[2]}.20${match[3]}` : display;
}
