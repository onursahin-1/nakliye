import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { WizardLayout } from '@/features/listings/ListingUi';
import { ErrorNote, Pill, PrimaryButton, Screen } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { AlertIcon, BellIcon, CheckIcon, ChevronRightIcon, ClockIcon, FileIcon, SlidersIcon, TruckIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import type { DocumentStatus, OnboardingView } from './api';
import { FileLinks, historyText } from './DocumentCard';
import { DOCUMENT_TEXTS, STATUS_TEXTS } from './documentTexts';
import { useOnboarding } from './useOnboarding';
import { Tappable } from '@/ui/Tappable';

type Stage = 'review' | 'rejected' | 'approved';

const STAGES: Record<Stage, { title: string; body: string; step: number }> = {
  review: { title: 'Belgelerin inceleniyor', body: 'Sonuç gelince bildirim alırsın. Ekranı aşağı çekerek yenileyebilirsin.', step: 2 },
  rejected: { title: 'Bir belgen düzeltilmeli', body: 'Reddedilen belgeyi yeniden yükleyince başvurun tekrar incelemeye alınır.', step: 2 },
  approved: { title: 'Hesabın aktif', body: 'Belgelerin onaylandı. Profilinde artık "doğrulanmış" rozetleri görünüyor.', step: 3 },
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

/** UC-07 adım 6–7 ve 7a: başvurunun durumu (tasarım: Başvurun). */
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
  return <StatusView view={onboarding.data} stage={stage} refreshing={onboarding.isRefetching} onRefresh={() => void onboarding.refetch()} />;
}

type StatusProps = { view: OnboardingView; stage: Stage; refreshing: boolean; onRefresh: () => void };

function StatusView({ view, stage, refreshing, onRefresh }: StatusProps) {
  const router = useRouter();
  const texts = STAGES[stage];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const driver = view.user.role === 'driver';

  const header = (
    <DarkHero backLabel="Geri dön" onBack={back} title={texts.title} large kicker="BAŞVURUN" right={<Ring step={texts.step} danger={stage === 'rejected'} />}>
      <Text style={heroText.line}>{texts.body}</Text>
    </DarkHero>
  );

  return (
    <WizardLayout
      header={header}
      page={0}
      onRefresh={onRefresh}
      refreshing={refreshing}
      footer={
        stage === 'rejected' ? (
          <PrimaryButton label="Belgeleri düzelt" onPress={() => router.replace('/belgeler')} />
        ) : stage === 'approved' ? (
          <PrimaryButton label="Ana sayfaya dön" onPress={back} />
        ) : undefined
      }>
      <Text style={styles.section}>YOLCULUĞUN</Text>
      <Timeline view={view} stage={stage} />

      {stage === 'approved' ? null : (
        <>
          <Text style={[styles.section, styles.sectionGap]}>BU SIRADA</Text>
          <View style={styles.tiles}>
            {driver ? (
              <Tile dark icon={<SlidersIcon size={24} color={colors.accent} />} title="Yük tercihlerin" body="Onay gelince hazır olsun" onPress={() => router.push('/tercihler')} />
            ) : null}
            <Tile icon={<BellIcon size={24} color={colors.link} />} title="Bildirimler" body="Sonuç burada da görünür" onPress={() => router.push('/bildirimler')} />
          </View>
        </>
      )}
      <Wallet view={view} />
    </WizardLayout>
  );
}

/** "2/3 adım" halkası. */
function Ring({ step, danger }: { step: number; danger: boolean }) {
  const size = 96;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View style={styles.ring} accessible accessibilityLabel={`Adım ${step} / 3`}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.inkRaised} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={danger ? colors.danger : colors.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(length * step) / 3} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringLabel}>
        <Text style={styles.ringValue}>{step}/3</Text>
        <Text style={styles.ringUnit}>adım</Text>
      </View>
    </View>
  );
}

type StepState = 'done' | 'now' | 'failed' | 'todo';
type Step = { when: string | null; title: string; body: string; state: StepState };

function reviewStep(view: OnboardingView, stage: Stage): Step {
  const title = 'Yönetici incelemesi';
  if (stage === 'review') return { when: 'şimdi', title, body: 'Belgelerin kontrol ediliyor. Sonuç burada ve bildirimlerde görünür.', state: 'now' };
  const reviewed = view.documents
    .map((slot) => slot.current?.reviewedAt)
    .filter((at): at is string => !!at)
    .sort((a, b) => a.localeCompare(b));
  const when = reviewed.length > 0 ? dateTime(reviewed[reviewed.length - 1]) : null;
  if (stage === 'approved') return { when, title, body: 'Belgelerin onaylandı.', state: 'done' };
  const rejected = view.documents.find((slot) => slot.current?.status === 'rejected');
  return { when, title, body: `${rejected ? DOCUMENT_TEXTS[rejected.type].title : 'Bir belge'} reddedildi.`, state: 'failed' };
}

function stepsOf(view: OnboardingView, stage: Stage): Step[] {
  const names = view.documents.filter((slot) => slot.current !== null).map((slot) => DOCUMENT_TEXTS[slot.type].title);
  const driver = view.user.role === 'driver';
  const approved = stage === 'approved';
  return [
    { when: null, title: 'Hesap açıldı', body: `Telefonunu doğruladın, ${driver ? 'şoför' : 'işveren'} olarak kaydoldun.`, state: 'done' },
    {
      when: view.user.submittedAt ? dateTime(view.user.submittedAt) : null,
      title: 'Belgeler yüklendi',
      body: names.length > 0 ? `${names.join(', ')} gönderildi.` : 'Belgelerin gönderildi.',
      state: 'done',
    },
    reviewStep(view, stage),
    {
      when: null,
      title: approved ? 'Hesap açık' : 'Hesabın aktif',
      body: driver ? 'Talep gönderip iş alabilirsin.' : 'İlan verip şoför bulabilirsin.',
      state: approved ? 'done' : 'todo',
    },
  ];
}

function Timeline({ view, stage }: { view: OnboardingView; stage: Stage }) {
  const steps = stepsOf(view, stage);
  return (
    <View>
      {steps.map((step, i) => (
        <View key={step.title} style={styles.step} accessible accessibilityLabel={`${step.title}: ${step.body}`}>
          <Text style={[styles.when, step.state === 'now' && styles.whenNow]}>{step.when ?? ''}</Text>
          <View style={styles.rail}>
            <Dot state={step.state} last={i === steps.length - 1} />
            {i < steps.length - 1 ? <View style={[styles.railLine, step.state === 'done' && styles.railDone]} /> : null}
          </View>
          <View style={styles.stepText}>
            <Text style={[styles.stepTitle, step.state === 'todo' && styles.stepTitleTodo, step.state === 'failed' && styles.stepTitleFailed]}>{step.title}</Text>
            <Text style={styles.stepBody}>{step.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Dot({ state, last }: { state: StepState; last: boolean }) {
  if (state === 'done') {
    return (
      <View style={[styles.dot, styles.dotDone]}>
        <CheckIcon size={18} color={colors.surface} />
      </View>
    );
  }
  if (state === 'now') {
    return (
      <View style={styles.dotHalo}>
        <View style={[styles.dot, styles.dotNow]}>
          <ClockIcon size={18} color={colors.accentText} />
        </View>
      </View>
    );
  }
  if (state === 'failed') {
    return (
      <View style={[styles.dot, styles.dotFailed]}>
        <AlertIcon size={18} color={colors.surface} />
      </View>
    );
  }
  return <View style={[styles.dot, styles.dotTodo]}>{last ? <TruckIcon size={16} color={colors.textMuted} /> : null}</View>;
}

function Tile({ icon, title, body, dark = false, onPress }: { icon: React.ReactNode; title: string; body: string; dark?: boolean; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={[styles.tile, dark && styles.tileDark]}>
      {icon}
      <View style={styles.tileText}>
        <Text style={[styles.tileTitle, dark && styles.tileTitleDark]}>{title}</Text>
        <Text style={[styles.tileBody, dark && styles.tileBodyDark]}>{body}</Text>
      </View>
    </Tappable>
  );
}

/** "Belge cüzdanım": dokununca belgelerin durumu ve dosyaları açılır. */
function Wallet({ view }: { view: OnboardingView }) {
  const [open, setOpen] = useState(view.user.status === 'rejected');
  const uploaded = view.documents.filter((slot) => slot.current !== null);
  const pending = uploaded.filter((slot) => slot.current!.status === 'pending').length;
  const optional = view.documents.filter((slot) => !slot.required && slot.current === null).map((slot) => DOCUMENT_TEXTS[slot.type].title.split(' ')[0]);
  const summary = [pending > 0 ? `${pending} belge inceleniyor` : `${uploaded.length} belge`, ...optional.map((name) => `${name} isteğe bağlı`)].join(' · ');
  return (
    <View style={styles.wallet}>
      <Tappable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Belge cüzdanım: ${summary}`} onPress={() => setOpen(!open)} style={styles.walletHead}>
        <View style={styles.walletIcon}>
          <FileIcon size={22} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.walletTitle}>Belge cüzdanım</Text>
          <Text style={styles.walletBody}>{summary}</Text>
        </View>
        <View style={open ? styles.chevronOpen : undefined}>
          <ChevronRightIcon size={18} color={colors.textMuted} />
        </View>
      </Tappable>
      {open
        ? uploaded.map((slot) => (
            <View key={slot.type} style={styles.doc}>
              <View style={styles.docRow}>
                <Text style={styles.docTitle}>{DOCUMENT_TEXTS[slot.type].title}</Text>
                <Pill label={STATUS_TEXTS[slot.current!.status]} {...PILL_COLORS[slot.current!.status]} />
              </View>
              {slot.current!.status === 'rejected' && slot.current!.rejectionReason ? <Text style={styles.reason}>Gerekçe: {slot.current!.rejectionReason}</Text> : null}
              <Text style={styles.walletBody}>{historyText(slot)}</Text>
              <FileLinks slot={slot} />
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  flex: { flex: 1 },
  ring: { width: 96, height: 96 },
  ringLabel: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontSize: 26, fontWeight: '800', color: colors.inkText },
  ringUnit: { fontSize: 13, color: colors.inkMuted },
  section: { marginBottom: 14, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  sectionGap: { marginTop: 12 },
  step: { flexDirection: 'row', gap: 12, minHeight: 84 },
  when: { width: 64, paddingTop: 8, fontSize: 13, fontWeight: '700', color: colors.textMuted, textAlign: 'right' },
  whenNow: { color: colors.text },
  rail: { width: 44, alignItems: 'center' },
  railLine: { flex: 1, width: 3, backgroundColor: colors.border },
  railDone: { backgroundColor: colors.success },
  dot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.success },
  dotHalo: { width: 46, height: 46, borderRadius: 23, marginVertical: -4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  dotNow: { backgroundColor: colors.accent },
  dotFailed: { backgroundColor: colors.danger },
  dotTodo: { borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  stepText: { flex: 1, paddingBottom: 18, gap: 2 },
  stepTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  stepTitleTodo: { color: colors.textMuted },
  stepTitleFailed: { color: colors.dangerText },
  stepBody: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 130, padding: 16, justifyContent: 'space-between', borderRadius: radius.sheet - 4, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tileDark: { backgroundColor: colors.ink, borderColor: colors.ink },
  tileText: { gap: 2 },
  tileTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  tileTitleDark: { color: colors.inkText },
  tileBody: { fontSize: 13, color: colors.textMuted },
  tileBodyDark: { color: colors.inkMuted },
  wallet: { marginTop: 14, borderRadius: radius.sheet - 4, backgroundColor: colors.surface, overflow: 'hidden', ...shadow, shadowOpacity: 0.05 },
  walletHead: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, minHeight: 72 },
  walletIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  walletTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  walletBody: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  doc: { gap: 6, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  docRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  docTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
});
