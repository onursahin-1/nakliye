import { useMutation } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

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

import { onboardingApi, type OnboardingView, type ProfileInput } from './api';
import { DocumentCard } from './DocumentCard';
import { describeMissing } from './documentTexts';
import { useOnboarding, useOnboardingCache } from './useOnboarding';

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

/** Henüz kaydedilmemiş form alanlarıyla birlikte göndermek için eksikler. */
function localMissing(view: OnboardingView, fields: ProfileFields, isShipper: boolean): string[] {
  const missing: string[] = [];
  if (fields.fullName.trim().length < 3) missing.push('fullName');
  if (isShipper && (fields.companyName.trim().length < 3 || !/^\d{10}$/.test(fields.taxNumber))) missing.push('company');
  return [...missing, ...view.missing.filter((item) => item !== 'fullName' && item !== 'company')];
}

function DocumentsForm({ view }: { view: OnboardingView }) {
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const cache = useOnboardingCache();
  const [fields, setFields] = useState(() => initialFields(view));
  const isShipper = view.user.role === 'shipper';
  const missing = localMissing(view, fields, isShipper);

  const submit = useMutation({
    mutationFn: async () => {
      const input: ProfileInput = isShipper
        ? { fullName: fields.fullName, companyName: fields.companyName, taxNumber: fields.taxNumber }
        : { fullName: fields.fullName };
      await onboardingApi.updateProfile(input);
      return onboardingApi.submit();
    },
    onSuccess: (result) => {
      cache.set(result);
      setUser(result.user);
      router.replace('/basvuru');
    },
  });

  const update = (patch: Partial<ProfileFields>) => setFields((current) => ({ ...current, ...patch }));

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
          <DocumentCard key={slot.type} slot={slot} canEdit={view.canEdit} onUploaded={() => void cache.refresh()} />
        ))}
      </View>

      <View style={styles.note}>
        <LockIcon size={20} color={colors.info} />
        <Text style={styles.noteText}>
          Belgelerin şifreli saklanır ve yalnızca onay veren yönetici görür.{' '}
          {isShipper ? 'Şoförler belgeyi değil, "doğrulanmış firma" rozetini görür.' : 'İşverenler belgenin kendisini değil, "onaylı" rozetini görür.'}
        </Text>
      </View>

      {submit.error ? (
        <View style={styles.error}>
          <ErrorNote>{submit.error instanceof ApiError ? submit.error.message : 'Gönderilemedi. Tekrar dene.'}</ErrorNote>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <PrimaryButton label="Onaya gönder" disabled={missing.length > 0} loading={submit.isPending} onPress={() => submit.mutate()} />
      {missing.length > 0 ? (
        <Text style={styles.hint}>Göndermek için {describeMissing(missing)} gerekli.</Text>
      ) : null}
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

function ShipperFields({ fields, onChange }: FieldsProps) {
  const taxError =
    fields.taxNumber.length > 0 && fields.taxNumber.length < 10 ? `Vergi numarası 10 haneli olmalı (${fields.taxNumber.length}/10).` : null;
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
