import type { DocumentType, UserRole } from '../../api/types'

export const DOCUMENT_TITLES: Record<DocumentType, string> = {
  driverLicense: 'Sürücü belgesi',
  src: 'SRC belgesi',
  adr: 'ADR belgesi',
  taxCertificate: 'Vergi levhası',
}

/** Görüntüleyicideki sayfa adları: ehliyetin iki yüzü, diğerlerinde sayfa. */
export function pageLabel(type: DocumentType, index: number): string {
  if (type === 'driverLicense') return index === 0 ? 'Ön yüz' : 'Arka yüz'
  return `Sayfa ${index + 1}`
}

export const ROLE_LABELS: Record<UserRole, string> = {
  driver: 'Şoför',
  shipper: 'İşveren',
  admin: 'Yönetici',
}

/** Hazır ret gerekçeleri; seçilen gerekçenin metni düzenlenebilir. "Diğer" boş başlar. */
export const REJECTION_REASONS = [
  { id: 'blur', label: 'Fotoğraf okunmuyor', text: 'Fotoğraf bulanık; belge üzerindeki bilgiler okunmuyor. Işıklı bir yerde yeniden çek.' },
  { id: 'missingPage', label: 'Eksik sayfa', text: 'Belgenin bir yüzü ya da sayfası eksik. Tüm sayfaları yükle.' },
  { id: 'expired', label: 'Süresi geçmiş', text: 'Belgenin geçerlilik süresi dolmuş. Güncel belgeni yükle.' },
  { id: 'wrong', label: 'Yanlış belge', text: 'Yüklenen dosya istenen belge değil. Doğru belgeyi yükle.' },
  { id: 'mismatch', label: 'Bilgiler uyuşmuyor', text: 'Belgedeki bilgiler başvurudaki bilgilerle uyuşmuyor.' },
  { id: 'other', label: 'Diğer', text: '' },
] as const

export type ReasonId = (typeof REJECTION_REASONS)[number]['id']

/** Listede ve başlıkta görünen ad: işverende firma unvanı, şoförde ad soyad. */
export function applicantName(a: { role: UserRole; fullName: string | null; companyName?: string | null }): string {
  if (a.role === 'shipper' && a.companyName) return a.companyName
  return a.fullName ?? 'Adı girilmemiş'
}
