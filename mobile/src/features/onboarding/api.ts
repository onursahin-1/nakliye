import { File } from 'expo-file-system';

import { apiGetFile, apiRequest } from '@/api/client';
import type { UserInfo } from '@/features/auth/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-07 adım 5–7). */
export type DocumentType = 'driverLicense' | 'src' | 'adr' | 'taxCertificate';

export type DocumentStatus = 'pending' | 'approved' | 'rejected';

export type DocumentInfo = {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  /** yyyy-MM-dd; null: süresiz veya sorulmayan */
  validUntil: string | null;
  fileCount: number;
  uploadedAt: string;
  /** Yöneticinin onay ya da ret zamanı; incelemedeki belgede null. Eski sunucu göndermeyebilir. */
  reviewedAt?: string | null;
  rejectionReason: string | null;
};

export type DocumentSlot = {
  type: DocumentType;
  required: boolean;
  minFiles: number;
  maxFiles: number;
  asksValidity: boolean;
  validityRequired: boolean;
  current: DocumentInfo | null;
  /** Şimdi bu türde belge yüklenebilir mi (aktif hesapta: eksik, reddedilmiş ya da süresi dolmuş). */
  canUpload: boolean;
};

export type OnboardingView = {
  user: UserInfo;
  company: { name: string; taxNumber: string } | null;
  documents: DocumentSlot[];
  canEdit: boolean;
  canSubmit: boolean;
  /** "fullName", "company" veya belge türü */
  missing: string[];
};

export type ProfileInput = { fullName: string; companyName?: string; taxNumber?: string };

/**
 * Telefonda seçilmiş, yüklenmeye hazır dosya. Web'de seçiciler geçici bir blob: adresi verir; içerik seçilirken
 * okunur ve `blob` olarak taşınır (H18).
 */
export type PickedFile = { uri: string; name: string; mimeType: string; blob?: Blob };

/** Forma eklenecek dosya: web'de okunmuş içerik, telefonda dosya yolunu saran expo-file-system File nesnesi. */
export function filePart(file: PickedFile): Blob {
  return file.blob ?? (new File(file.uri) as unknown as Blob);
}

/**
 * Yükleme formu. Dosya, expo-file-system'in File nesnesi olarak eklenir: Expo'nun fetch'i
 * React Native'in eski { uri, name, type } biçimini desteklemiyor ("Unsupported FormDataPart implementation").
 */
export function buildUploadForm(validUntil: string | null, files: PickedFile[]): FormData {
  const form = new FormData();
  if (validUntil) form.append('validUntil', validUntil);
  for (const file of files) {
    form.append('files', filePart(file), file.name);
  }
  return form;
}

export const onboardingApi = {
  get: () => withAccessToken((token) => apiRequest<OnboardingView>('/me/onboarding', { token })),

  updateProfile: (input: ProfileInput) =>
    withAccessToken((token) => apiRequest<OnboardingView>('/me/profile', { method: 'PUT', body: input, token })),

  upload: (type: DocumentType, validUntil: string | null, files: PickedFile[]) =>
    withAccessToken((token) =>
      apiRequest<DocumentInfo>(`/me/documents/${type}`, { method: 'POST', form: buildUploadForm(validUntil, files), token }),
    ),

  submit: () => withAccessToken((token) => apiRequest<OnboardingView>('/me/submit', { method: 'POST', token })),

  /** Kullanıcının kendi belgesinin bir dosyası (index 0: ön yüz / ilk sayfa). */
  readFile: (documentId: string, index: number) =>
    withAccessToken((token) => apiGetFile(`/me/documents/${documentId}/files/${index}`, token)),
};
