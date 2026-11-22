/** Para ve tarih biçimleri (Intl'e güvenmeden: Hermes'te her yerel ayar yok). */

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

/** Türkiye saati UTC+3 (yaz saati yok). */
export const TURKEY_OFFSET_MINUTES = 180;

function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 18500 → "₺18.500", 555.5 → "₺555,50" */
export function money(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const whole = Math.trunc(rounded);
  const cents = Math.round(Math.abs(rounded - whole) * 100);
  return `₺${group(whole)}${cents ? `,${String(cents).padStart(2, '0')}` : ''}`;
}

/** 383.4 → "383 km" */
export function km(value: number): string {
  return `${group(Math.round(value))} km`;
}

/**
 * FR-06: ilan formundaki mesafe satırı. Sunucu OSRM ile karayolu mesafesini ölçtüyse ("road") kesin, kuş uçuşu
 * tahminiyse ("straightLine") "≈" ile gösterilir.
 */
export function routeText(quote: { roadKm: number; minTransitHours: number; distanceMethod: string }): string {
  const distance = quote.distanceMethod === 'road' ? `${km(quote.roadKm)} karayolu` : `≈ ${km(quote.roadKm)}`;
  return `${distance} · yaklaşık ${quote.minTransitHours} saat yol`;
}

/** 306.4 → "306,4" */
export function decimal(value: number): string {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Türkiye saatindeki karşılığı (UTC alanları kullanılarak). */
export function inTurkey(date: Date): Date {
  return new Date(date.getTime() + TURKEY_OFFSET_MINUTES * 60_000);
}

/** "29 Eki 14:00" */
export function dateTime(iso: string): string {
  const t = inTurkey(new Date(iso));
  const hh = String(t.getUTCHours()).padStart(2, '0');
  const mm = String(t.getUTCMinutes()).padStart(2, '0');
  return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${hh}:${mm}`;
}

/** "Çar 29 Eki" */
export function dayLabel(date: Date): { dow: string; day: string; month: string } {
  const t = inTurkey(date);
  return { dow: DAYS[t.getUTCDay()], day: String(t.getUTCDate()), month: MONTHS[t.getUTCMonth()] };
}

/** "Çarşamba", "28", "Ekim" */
export function longDayLabel(date: Date): { dow: string; day: string; month: string } {
  const t = inTurkey(date);
  return { dow: DAYS_LONG[t.getUTCDay()], day: String(t.getUTCDate()), month: MONTHS_LONG[t.getUTCMonth()] };
}

/** "14:00" (Türkiye saatiyle) */
export function clock(date: Date): string {
  const t = inTurkey(date);
  return `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
}

/** "Çar 29 Eki 08:00–12:00" */
export function windowText(fromIso: string, toIso: string): string {
  const from = new Date(fromIso);
  const { dow, day, month } = dayLabel(from);
  const time = (iso: string) => dateTime(iso).split(' ')[2];
  return `${dow} ${day} ${month} ${time(fromIso)}–${time(toIso)}`;
}
