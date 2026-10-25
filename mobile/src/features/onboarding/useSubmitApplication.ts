import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError } from '@/api/client';

import { onboardingApi, type DocumentType, type OnboardingView, type ProfileInput } from './api';
import type { SubmissionPlan } from './draftModel';

/** Hangi belgenin yüklenmesinin başarısız olduğunu taşır; kartta gösterilir. */
class UploadFailure extends Error {
  constructor(
    readonly type: DocumentType,
    readonly uploaded: DocumentType[],
    cause: unknown,
  ) {
    super(cause instanceof ApiError ? cause.message : 'Belge yüklenemedi. Tekrar dene.');
  }
}

type Callbacks = {
  onSuccess: (view: OnboardingView) => void;
  /** Bir kısmı yüklendiyse: o belgelerin taslakları temizlenir, ekran yenilenir. */
  onPartialUpload: (uploaded: DocumentType[]) => void;
};

/**
 * "Onaya gönder": bilgileri kaydeder, hazır belgeleri sırayla yükler, sonra başvuruyu gönderir.
 * Bir belge yüklenemezse durur ve hatayı o belgenin kartında gösterir.
 */
export function useSubmitApplication({ onSuccess, onPartialUpload }: Callbacks) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [uploadErrors, setUploadErrors] = useState<Partial<Record<DocumentType, string>>>({});

  const mutation = useMutation({
    mutationFn: async ({ profile, plan }: { profile: ProfileInput; plan: SubmissionPlan }) => {
      setUploadErrors({});
      await onboardingApi.updateProfile(profile);
      const uploaded: DocumentType[] = [];
      for (const [index, upload] of plan.uploads.entries()) {
        setProgress({ done: index, total: plan.uploads.length });
        try {
          await onboardingApi.upload(upload.type, upload.validUntil, upload.files);
          uploaded.push(upload.type);
        } catch (error) {
          throw new UploadFailure(upload.type, uploaded, error);
        }
      }
      setProgress(null);
      return onboardingApi.submit();
    },
    onSuccess,
    onError: (error) => {
      setProgress(null);
      if (error instanceof UploadFailure) {
        setUploadErrors({ [error.type]: error.message });
        onPartialUpload(error.uploaded);
      }
    },
  });

  const generalError =
    mutation.error && !(mutation.error instanceof UploadFailure)
      ? mutation.error instanceof ApiError
        ? mutation.error.message
        : 'Gönderilemedi. Tekrar dene.'
      : null;

  return {
    submit: mutation.mutate,
    isPending: mutation.isPending,
    progress,
    uploadErrors,
    generalError,
    failed: mutation.error instanceof UploadFailure,
  };
}
