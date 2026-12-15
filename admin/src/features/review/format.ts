/** Tarih ve süre biçimleri (Türkiye saati). */

const DATE_TIME = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Istanbul',
})

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

/** "25 Eki 14:32" */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso))
}

const DAY_MONTH = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' })
const CLOCK = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })

/** Dar alanlar için gün ve saat ayrı: ["25 Eki", "14:32"]. */
export function splitDateTime(iso: string): [string, string] {
  const date = new Date(iso)
  return [DAY_MONTH.format(date), CLOCK.format(date)]
}

/** "2031-08-12" → "12.08.2031" */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-')
  return `${d}.${m}.${y}`
}

/** Bekleme süresi: "45 dk", "27 sa", 3 günden sonra "4 gün". */
export function formatWait(submittedAt: string, now: number): string {
  const ms = Math.max(0, now - new Date(submittedAt).getTime())
  if (ms < HOUR_MS) return `${Math.max(1, Math.floor(ms / 60_000))} dk`
  if (ms < 3 * DAY_MS) return `${Math.floor(ms / HOUR_MS)} sa`
  return `${Math.floor(ms / DAY_MS)} gün`
}

/** 24 saati geçen başvurular listede işaretlenir. */
export function isLate(submittedAt: string, now: number): boolean {
  return now - new Date(submittedAt).getTime() >= DAY_MS
}

/** Geçerlilik tarihine kalan gün (bugün = 0, geçmişse negatif). Türkiye takvim günüyle. */
export function daysUntil(isoDate: string, now: number): number {
  const today = new Date(new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }))
  return Math.round((new Date(isoDate).getTime() - today.getTime()) / DAY_MS)
}

/** 1 258 291 → "1,2 MB" */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`
}
