import type { Dispute, DisputeDecision, DisputeReason, Side } from './api'

export const MIN_REASON = 10
export const MAX_REASON = 400

export const REASON_LABELS: Record<DisputeReason, string> = {
  missingOrDamaged: 'Eksik ya da hasarlı',
  delay: 'Gecikme',
  paymentDisagreement: 'Ücret anlaşmazlığı',
  other: 'Diğer',
}

export const DECISION_LABELS: Record<DisputeDecision, string> = {
  fullPaymentToDriver: 'Tamamı şoföre',
  partialPayment: 'Kısmi ödeme',
  refundToShipper: 'İşverene iade',
}

/** Durum geçmişinde her adımın adı; yönetici kanıt fotoğrafının hangi adıma ait olduğunu görür (H27). */
export const EVENT_LABELS: Record<string, string> = {
  matched: 'Eşleşti',
  loaded: 'Yüklendi',
  inTransit: 'Yola çıktı',
  delivered: 'Teslim edildi',
  completed: 'Teslim onaylandı',
  disputed: 'İtiraz açıldı',
  cancelled: 'İptal edildi',
}

/** Fotoğraf düğmesinin adı: "Yükleme fotoğrafını göster", "Teslim fotoğrafını göster". */
export function photoButtonLabel(status: string): string {
  if (status === 'loaded') return 'Yükleme fotoğrafını göster'
  if (status === 'delivered') return 'Teslim fotoğrafını göster'
  return 'Fotoğrafı göster'
}

export const SIDE_LABELS: Record<Side | 'admin', string> = { driver: 'Şoför', shipper: 'İşveren', admin: 'Yönetici' }

export type DecisionForm = { decision: DisputeDecision | null; amount: string; reason: string }

export const emptyForm: DecisionForm = { decision: null, amount: '', reason: '' }

/** "10.000,50" ya da "10000.5" → 10000.5; geçersizse null. */
export function parseAmount(text: string): number | null {
  const compact = text.replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return null
  return Number(compact)
}

/**
 * Sunucudaki kuralların aynısı (DisputeViews.Split): tamamı şoföre → şoför payı; kısmi → girilen tutar şoföre,
 * şoför payının kalanı işverene; iade → navlunun tamamı işverene.
 */
export function splitOf(decision: DisputeDecision, amount: number | null, job: { freight: number; driverPayout: number }) {
  if (decision === 'fullPaymentToDriver') return { driver: job.driverPayout, shipper: 0 }
  if (decision === 'refundToShipper') return { driver: 0, shipper: job.freight }
  const driver = amount ?? 0
  return { driver, shipper: Math.round((job.driverPayout - driver) * 100) / 100 }
}

/** Gönderilmeden önce gösterilecek ilk hata; her şey tamamsa null. */
export function formError(form: DecisionForm, driverPayout: number): string | null {
  if (!form.decision) return 'Bir karar seç.'
  if (form.decision === 'partialPayment') {
    const amount = parseAmount(form.amount)
    if (amount === null || amount <= 0 || amount >= driverPayout) return 'Şoföre geçecek tutar 0 ile şoför payı arasında olmalı.'
  }
  const reason = form.reason.trim().length
  if (reason < MIN_REASON || reason > MAX_REASON) return `Gerekçe ${MIN_REASON} ile ${MAX_REASON} karakter arasında olmalı.`
  return null
}

/** Kaydırıcının değeri: yazılan tutar 0 ile şoför payı arasına sıkıştırılır; boş ya da geçersizse 0. */
export function sliderValue(text: string, driverPayout: number): number {
  const amount = parseAmount(text) ?? 0
  return Math.min(Math.max(amount, 0), driverPayout)
}

/** Tam lira adım; şoför payı 100 TL'nin altındaysa kuruş. */
export function sliderStep(driverPayout: number): number {
  return driverPayout >= 100 ? 1 : 0.01
}

/** Şoför payının yüzde kaçı şoföre geçiyor: "%50". */
export function payoutShare(amount: number, driverPayout: number): string {
  if (driverPayout <= 0) return '%0'
  return `%${Math.round((amount / driverPayout) * 100)}`
}

/** UC-14 4a: karşı taraf yanıt verdiyse ya da süresi dolduysa karar verilebilir. */
export function canDecide(dispute: Dispute, now: number): boolean {
  return dispute.status === 'open' && (dispute.responded || now >= new Date(dispute.responseDueAt).getTime())
}

export function money(value: number): string {
  return `₺${value.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}
