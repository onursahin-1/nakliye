import { Redirect, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { ErrorNote, Pill, PrimaryButton, Screen, textStyles } from '@/ui/components';
import { AlertIcon, CheckIcon, ClockIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { DocumentStatus, OnboardingView } from './api';
import { FileLinks, historyText } from './DocumentCard';
import { DOCUMENT_TEXTS, STATUS_TEXTS } from './documentTexts';
import { useOnboarding } from './useOnboarding';

type Stage = 'review' | 'rejected' | 'approved';

const STAGES: Record<Stage, { title: string; body: string; tone: string; soft: string }> = {
  review: {
    title: 'Belgelerin inceleniyor',
    body: 'Yönetici belgelerini kontrol edince sonuç burada görünür; ekranı aşağı çekerek yenileyebilirsin. Bu sırada ilanlara göz atabilirsin, ama iş alamazsın.',
    tone: colors.link,
    soft: colors.accentSoft,
  },
  rejected: {
    title: 'Bir belgen düzeltilmeli',
    body: 'Reddedilen belgeyi yeniden yükleyince başvurun tekrar incelemeye alınır.',
    tone: colors.dangerText,
    soft: colors.dangerSoft,
  },
  approved: {
    title: 'Hesabın aktif',
    body: 'Belgelerin onaylandı. Profilinde artık "doğrulanmış" rozetleri görünüyor.',
    tone: colors.success,
    soft: colors.successSoft,
  },
};

const PILL_COLORS: Record<DocumentStatus, { color: string; background: string }> = {
  pending: { color: colors.link, background: colors.accentSoft },
  approved: { color: colors.success, background: colors.successSoft },
  rejected: { color: colors.dangerText, background: colors.dangerSoft },
};

function stageOf(view: OnboardingView): Stage | null {
  if (view.user.status === 'active') return 'approved';
  if (view.user.status === 'rejected') return 'rejected';
  return view.user.submittedAt ? 'review' : null;
}

/** UC-07 adım 6–7 ve 7a: başvurunun durumu (tasarım: Onay). */
export function ApplicationStatusScreen() {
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
        <ErrorNote>{onboarding.error instanceof ApiError ? onboarding.error.message : 'Durum yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }

  const stage = stageOf(onboarding.data);
  // Henüz gönderilmemiş başvurunun durumu yok: belge ekranına dönülür.
  if (!stage) return <Redirect href="/belgeler" />;
  return (
    <StatusView
      view={onboarding.data}
      stage={stage}
      refreshing={onboarding.isRefetching}
      onRefresh={() => void onboarding.refetch()}
    />
  );
}

type StatusProps = { view: OnboardingView; stage: Stage; refreshing: boolean; onRefresh: () => void };

function StatusView({ view, stage, refreshing, onRefresh }: StatusProps) {
  const router = useRouter();
  const texts = STAGES[stage];
  const Icon = stage === 'approved' ? CheckIcon : stage === 'rejected' ? AlertIcon : ClockIcon;
  const uploaded = view.documents.filter((slot) => slot.current !== null);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={[styles.icon, { backgroundColor: texts.soft }]}>
        <Icon size={32} color={texts.tone} />
      </View>
      <Text accessibilityRole="header" style={textStyles.title}>
        {texts.title}
      </Text>
      <Text style={textStyles.lead}>{texts.body}</Text>

      <View style={styles.list}>
        {uploaded.map((slot, index) => (
          <View key={slot.type} style={[styles.item, index > 0 && styles.itemDivider]}>
            <View style={styles.itemRow}>
              <Text style={styles.itemTitle}>{DOCUMENT_TEXTS[slot.type].title}</Text>
              <Pill label={STATUS_TEXTS[slot.current!.status]} {...PILL_COLORS[slot.current!.status]} />
            </View>
            {slot.current!.status === 'rejected' && slot.current!.rejectionReason ? (
              <Text style={styles.reason}>Gerekçe: {slot.current!.rejectionReason}</Text>
            ) : null}
            <Text style={styles.history}>{historyText(slot)}</Text>
            <FileLinks slot={slot} />
          </View>
        ))}
      </View>

      <View style={styles.spacer} />
      {stage === 'rejected' ? (
        <PrimaryButton label="Belgeleri düzelt" onPress={() => router.replace('/belgeler')} />
      ) : (
        <PrimaryButton label="Ana sayfaya dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  icon: { marginTop: 24, width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  list: {
    marginTop: 24,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  item: { padding: 14, gap: 6 },
  itemDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
  history: { fontSize: 13, color: colors.textMuted },
  spacer: { flex: 1, minHeight: 20 },
});
