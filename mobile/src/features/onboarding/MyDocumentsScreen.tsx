import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { BackButton, ErrorNote, PrimaryButton, Screen, textStyles } from '@/ui/components';
import { CheckIcon, LockIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import { onboardingApi, type DocumentSlot, type DocumentType, type OnboardingView } from './api';
import { DocumentCard } from './DocumentCard';
import { DOCUMENT_TEXTS } from './documentTexts';
import { evaluateDraft, initialDraft, type Draft, type DraftUpdate } from './draftModel';
import { useOnboarding, useOnboardingCache } from './useOnboarding';

/**
 * UC-01 4a: aktif hesap eksik, reddedilmiş ya da süresi dolmuş belgesini sonradan yükler.
 * Her belge kendi düğmesiyle gönderilir; hesap açık kalır, belge yönetici kuyruğuna "belge güncelleme" olarak düşer.
 */
export function MyDocumentsScreen() {
  const onboarding = useOnboarding();

  if (onboarding.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (onboarding.isError) {
    return (
      <Screen>
        <ErrorNote>{onboarding.error instanceof ApiError ? onboarding.error.message : 'Belgeler yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }
  return (
    <MyDocuments view={onboarding.data} refreshing={onboarding.isRefetching} onRefresh={() => void onboarding.refetch()} />
  );
}

type Drafts = Partial<Record<DocumentType, Draft>>;

type UploadRequest = { type: DocumentType; validUntil: string | null; files: Parameters<typeof onboardingApi.upload>[2] };

function MyDocuments({ view, refreshing, onRefresh }: { view: OnboardingView; refreshing: boolean; onRefresh: () => void }) {
  const router = useRouter();
  const cache = useOnboardingCache();
  const [drafts, setDrafts] = useState<Drafts>({});
  const [sent, setSent] = useState<DocumentType | null>(null);

  const upload = useMutation({
    mutationFn: ({ type, validUntil, files }: UploadRequest) => onboardingApi.upload(type, validUntil, files),
    onSuccess: (_, { type }) => {
      setDrafts((current) => {
        const next = { ...current };
        delete next[type];
        return next;
      });
      setSent(type);
      void cache.refresh();
    },
  });

  const updateDraft = (slot: DocumentSlot, update: DraftUpdate) => {
    setSent(null);
    setDrafts((current) => ({ ...current, [slot.type]: update(current[slot.type] ?? initialDraft(slot)) }));
  };

  const errorFor = (type: DocumentType) =>
    upload.isError && upload.variables?.type === type
      ? upload.error instanceof ApiError
        ? upload.error.message
        : 'Belge yüklenemedi. Tekrar dene.'
      : null;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.header}>
        <BackButton label="Geri dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>

      <Text accessibilityRole="header" style={textStyles.title}>
        Belgelerim
      </Text>
      <Text style={textStyles.lead}>
        Eksik, reddedilmiş ya da süresi dolmuş belgeni buradan yükleyebilirsin. Yönetici onaylayana kadar hesabın açık kalır.
      </Text>

      {sent ? (
        <View testID="upload-sent" style={styles.sent}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.sentText}>{DOCUMENT_TEXTS[sent].title} onaya gönderildi. Sonucu bu ekranda görürsün.</Text>
        </View>
      ) : null}

      <View style={styles.cards}>
        {view.documents.map((slot) => {
          const draft = drafts[slot.type] ?? initialDraft(slot);
          const state = evaluateDraft(slot, draft);
          const busy = upload.isPending && upload.variables?.type === slot.type;
          return (
            <DocumentCard
              key={slot.type}
              slot={slot}
              draft={draft}
              onDraftChange={(update) => updateDraft(slot, update)}
              canEdit={slot.canUpload && !upload.isPending}
              uploadError={errorFor(slot.type)}
              action={
                slot.canUpload && state.ready ? (
                  <PrimaryButton
                    label="Onaya gönder"
                    loading={busy}
                    disabled={upload.isPending && !busy}
                    onPress={() => upload.mutate({ type: slot.type, validUntil: state.validUntil, files: state.pickedFiles })}
                  />
                ) : null
              }
            />
          );
        })}
      </View>

      <View style={styles.note}>
        <LockIcon size={20} color={colors.info} />
        <Text style={styles.noteText}>
          İncelenen belge değiştirilemez; onaylı belge ancak süresi dolunca yenilenir. Belgelerin şifreli saklanır.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cards: { marginTop: 24, gap: 10 },
  sent: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  sentText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  note: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  noteText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});
