import { apiRequest } from '@/api/client';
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

/** Telefonda seçilmiş, yüklenmeye hazır dosya. */
export type PickedFile = { uri: string; name: string; mimeType: string };

function buildUploadForm(validUntil: string | null, files: PickedFile[]): FormData {
  const form = new FormData();
  if (validUntil) form.append('validUntil', validUntil);
  for (const file of files) {
    // React Native'de dosya, yolu (uri) verilerek eklenir; içeriği fetch kendisi okur.
    form.append('files', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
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
};
