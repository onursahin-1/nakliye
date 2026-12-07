import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';
import {
  BackButton,
  ErrorNote,
  PrimaryButton,
  ProgressSteps,
  Screen,
  TextField,
  textStyles,
} from '@/ui/components';
import { LockIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { DocumentSlot, DocumentType, OnboardingView, ProfileInput } from './api';
import { DocumentCard } from './DocumentCard';
import { DOCUMENT_TEXTS, describeMissing } from './documentTexts';
import { initialDraft, planSubmission, type Draft, type DraftUpdate, type SubmissionPlan } from './draftModel';
import { useOnboarding, useOnboardingCache } from './useOnboarding';
import { useSubmitApplication } from './useSubmitApplication';
import { isValidVkn } from './vkn';

/** UC-07 adım 5: şoför belgeleri veya işveren firma bilgileri (tasarım: Kayıt 4/4). */
export function DocumentsScreen() {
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
        <ErrorNote>{onboarding.error instanceof ApiError ? onboarding.error.message : 'Bilgiler yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }
  // İnceleme sürerken veya onaydan sonra düzenleme yok: durum ekranı gösterilir.
  if (!onboarding.data.canEdit) return <Redirect href="/basvuru" />;
  return <DocumentsForm view={onboarding.data} />;
}

type ProfileFields = { fullName: string; companyName: string; taxNumber: string };

function initialFields(view: OnboardingView): ProfileFields {
  return {
    fullName: view.user.fullName ?? '',
    companyName: view.company?.name ?? '',
    taxNumber: view.company?.taxNumber ?? '',
  };
}

/** "Onaya gönder" kapalıysa nedenleri: eksik bilgiler ve belgeler, yarım kalmış belgeler. */
function blockers(fields: ProfileFields, isShipper: boolean, plan: SubmissionPlan): string[] {
  const missing: string[] = [];
  if (fields.fullName.trim().length < 3) missing.push('fullName');
  if (isShipper && (fields.companyName.trim().length < 3 || !isValidVkn(fields.taxNumber))) missing.push('company');
  missing.push(...plan.missing);

  const reasons: string[] = [];
  if (missing.length > 0) reasons.push(`Göndermek için ${describeMissing(missing)} gerekli.`);
  for (const type of plan.incomplete) {
    reasons.push(`${DOCUMENT_TEXTS[type].title} isteğe bağlı: eksiklerini tamamla ya da "Temizle"ye bas.`);
  }
  return reasons;
}

function profileInput(fields: ProfileFields, isShipper: boolean): ProfileInput {
  return isShipper
    ? { fullName: fields.fullName, companyName: fields.companyName, taxNumber: fields.taxNumber }
    : { fullName: fields.fullName };
}

type Drafts = Partial<Record<DocumentType, Draft>>;

function DocumentsForm({ view }: { view: OnboardingView }) {
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const cache = useOnboardingCache();
  const [fields, setFields] = useState(() => initialFields(view));
  const [drafts, setDrafts] = useState<Drafts>({});
  const isShipper = view.user.role === 'shipper';
  const plan = planSubmission(view, drafts);
  const reasons = blockers(fields, isShipper, plan);

  const sender = useSubmitApplication({
    onSuccess: (result) => {
      cache.set(result);
      setUser(result.user);
      router.replace('/basvuru');
    },
    onPartialUpload: (uploaded) => {
      setDrafts((current) => {
        const next = { ...current };
        for (const type of uploaded) delete next[type];
        return next;
      });
      void cache.refresh();
    },
  });

  const update = (patch: Partial<ProfileFields>) => setFields((current) => ({ ...current, ...patch }));
  const updateDraft = (slot: DocumentSlot, update: DraftUpdate) =>
    setDrafts((current) => ({ ...current, [slot.type]: update(current[slot.type] ?? initialDraft(slot)) }));

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton label="Geri dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <ProgressSteps current={4} />
      </View>

      <Text accessibilityRole="header" style={textStyles.title}>
        {isShipper ? 'Firma bilgilerin' : 'Kimlik ve belgelerin'}
      </Text>
      <Text style={textStyles.lead}>
        {isShipper
          ? 'Şoförler, ilanı veren firmanın doğrulanmış olduğunu görür. Bu bilgiler faturalama için de kullanılır.'
          : 'İşverenler yalnızca belgesi onaylı şoförlerle çalışır. Fotoğrafın net ve belgenin süresinin geçmemiş olması yeterli.'}
      </Text>

      {isShipper ? <ShipperFields fields={fields} onChange={update} /> : <DriverFields fields={fields} onChange={update} />}

      <Text style={styles.section}>{isShipper ? 'BELGE' : 'BELGELER'}</Text>
      <View style={styles.cards}>
        {view.documents.map((slot) => (
          <DocumentCard
            key={slot.type}
            slot={slot}
            draft={drafts[slot.type] ?? initialDraft(slot)}
            onDraftChange={(update) => updateDraft(slot, update)}
            canEdit={view.canEdit && !sender.isPending}
            uploadError={sender.uploadErrors[slot.type]}
          />
        ))}
      </View>

      <View style={styles.note}>
        <LockIcon size={20} color={colors.info} />
        <Text style={styles.noteText}>
          Belgelerin şifreli saklanır ve yalnızca onay veren yönetici görür.{' '}
          {isShipper ? 'Şoförler belgeyi değil, "doğrulanmış firma" rozetini görür.' : 'İşverenler belgenin kendisini değil, "onaylı" rozetini görür.'}
        </Text>
      </View>

      {sender.generalError ? (
        <View style={styles.error}>
          <ErrorNote>{sender.generalError}</ErrorNote>
        </View>
      ) : null}
      {sender.failed ? (
        <View style={styles.error}>
          <ErrorNote>Bir belge yüklenemedi; ayrıntı ilgili kartta. Düzeltip tekrar gönder.</ErrorNote>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <PrimaryButton
        label="Onaya gönder"
        disabled={reasons.length > 0}
        loading={sender.isPending}
        onPress={() => sender.submit({ profile: profileInput(fields, isShipper), plan })}
      />
      {sender.progress ? (
        <Text style={styles.hint}>
          Belgeler yükleniyor ({sender.progress.done + 1}/{sender.progress.total})…
        </Text>
      ) : (
        reasons.map((reason) => (
          <Text key={reason} style={styles.hint}>
            {reason}
          </Text>
        ))
      )}
    </Screen>
  );
}

type FieldsProps = { fields: ProfileFields; onChange: (patch: Partial<ProfileFields>) => void };

function DriverFields({ fields, onChange }: FieldsProps) {
  return (
    <TextField
      label="Ad soyad"
      value={fields.fullName}
      onChangeText={(fullName) => onChange({ fullName })}
      autoComplete="name"
      textContentType="name"
      autoCapitalize="words"
    />
  );
}

function taxNumberError(taxNumber: string): string | null {
  if (taxNumber.length === 0) return null;
  if (taxNumber.length < 10) return `Vergi numarası 10 haneli olmalı (${taxNumber.length}/10).`;
  return isValidVkn(taxNumber) ? null : 'Vergi numarası geçersiz; rakamları kontrol et.';
}

function ShipperFields({ fields, onChange }: FieldsProps) {
  const taxError = taxNumberError(fields.taxNumber);
  return (
    <View>
      <TextField
        label="Firma unvanı"
        value={fields.companyName}
        onChangeText={(companyName) => onChange({ companyName })}
        autoCapitalize="words"
      />
      <TextField
        label="Vergi kimlik numarası"
        value={fields.taxNumber}
        onChangeText={(text) => onChange({ taxNumber: text.replace(/\D/g, '').slice(0, 10) })}
        keyboardType="number-pad"
        maxLength={10}
        error={taxError}
        hint="10 haneli VKN. Şahıs firmasıysan TC kimlik numaranı değil VKN'ni yaz."
      />
      <TextField
        label="Yetkili kişi"
        value={fields.fullName}
        onChangeText={(fullName) => onChange({ fullName })}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { marginTop: 24, marginBottom: 10, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  cards: { gap: 10 },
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
  error: { marginTop: 16 },
  spacer: { flex: 1, minHeight: 20 },
  hint: { marginTop: 10, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
