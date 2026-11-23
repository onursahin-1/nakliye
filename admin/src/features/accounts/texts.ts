import type { AccountHistoryItem, TrailerType, UserStatus } from '../../api/types'
import { DOCUMENT_TITLES } from '../review/texts'

export const STATUS_LABELS: Record<UserStatus, string> = {
  pendingApproval: 'Onay bekliyor',
  active: 'Aktif',
  rejected: 'Reddedildi',
  suspended: 'Askıda',
  deleted: 'Silindi',
}

/** Etiket rengi (index.css'teki pill-* sınıfları). */
export const STATUS_TONES: Record<UserStatus, 'good' | 'warn' | 'bad' | 'muted'> = {
  pendingApproval: 'warn',
  active: 'good',
  rejected: 'bad',
  suspended: 'bad',
  deleted: 'muted',
}

export const TRAILER_LABELS: Record<TrailerType, string> = {
  curtainsider: 'Tenteli dorse',
  boxTrailer: 'Kapalı kasa',
  reefer: 'Frigorifik',
  tanker: 'Tanker',
  flatbed: 'Açık kasa',
  lowbed: 'Lowbed',
}

/** Hesap geçmişindeki bir satırın metni. */
export function historyText(item: AccountHistoryItem): string {
  const doc = item.documentType ? DOCUMENT_TITLES[item.documentType] : ''
  switch (item.kind) {
    case 'registered':
      return 'Kayıt oldu'
    case 'submitted':
      return 'Belgelerini incelemeye gönderdi'
    case 'documentApproved':
      return `${doc} onaylandı`
    case 'documentRejected':
      return `${doc} reddedildi: "${item.reason ?? ''}"`
    case 'adminAdded':
      return 'Yönetici olarak eklendi'
    case 'suspended':
      return `Askıya alındı: "${item.reason ?? ''}"`
    default:
      return 'Askıdan çıkarıldı'
  }
}
