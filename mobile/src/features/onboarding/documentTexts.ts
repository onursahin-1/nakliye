import type { DocumentStatus, DocumentType } from './api';

/** Belge türlerinin ekrandaki adları (tasarımdaki metinler). */
export const DOCUMENT_TEXTS: Record<DocumentType, { title: string; subtitle: string; fileLabels: [string, string] }> = {
  driverLicense: {
    title: 'Sürücü belgesi (ehliyet)',
    subtitle: 'C veya CE sınıfı, ön ve arka yüz',
    fileLabels: ['Ön yüz', 'Arka yüz'],
  },
  src: {
    title: 'SRC belgesi',
    subtitle: 'Yurt içi eşya taşımacılığı (SRC 4)',
    fileLabels: ['Belge', '2. sayfa'],
  },
  adr: {
    title: 'ADR belgesi',
    subtitle: 'Tehlikeli madde taşımak için',
    fileLabels: ['Belge', '2. sayfa'],
  },
  taxCertificate: {
    title: 'Vergi levhası',
    subtitle: 'Son yılın levhası, PDF veya fotoğraf',
    fileLabels: ['Levha', '2. sayfa'],
  },
};

export const STATUS_TEXTS: Record<DocumentStatus, string> = {
  pending: 'İnceleniyor',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

const MISSING_TEXTS: Record<string, string> = {
  fullName: 'ad soyad',
  company: 'firma bilgileri',
  driverLicense: 'ehliyet',
  src: 'SRC belgesi',
  adr: 'ADR belgesi',
  taxCertificate: 'vergi levhası',
};

/** ["fullName","src"] → "ad soyad ve SRC belgesi" */
export function describeMissing(missing: string[]): string {
  const names = missing.map((item) => MISSING_TEXTS[item] ?? item);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}`;
}
