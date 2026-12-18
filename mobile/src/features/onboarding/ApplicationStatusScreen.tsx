import { Redirect, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { Href } from 'expo-router';
import type { ReactNode } from 'react';

import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { ErrorNote, Pill, PrimaryButton, Screen } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { AlertIcon, CheckIcon, ChevronRightIcon, ClockIcon, EyeIcon, FileIcon, PinIcon, TruckIcon } from '@/ui/icons';
import { RingGauge } from '@/ui/RingGauge';
import { Tappable } from '@/ui/Tappable';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TimelineRow, type TimelineTone } from '@/ui/Timeline';

import type { DocumentStatus, OnboardingView } from './api';
import { FileLinks, historyText } from './DocumentCard';
import { DOCUMENT_TEXTS, STATUS_TEXTS } from './documentTexts';
import { useOnboarding } from './useOnboarding';
import { WALLET_NAMES } from './walletModel';
import { dateTime } from '@/features/listings/format';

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

/** UC-07 adım 6–7 ve 7a: başvurunun durumu (tasarım: Yön 1 · Başvuru — adım halkası ve yolculuk şeridi). */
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

/** Halkadaki adım: hesap açıldı ve belgeler yüklendi (2/3), hesap aktif (3/3). */
const STEP_OF: Record<Stage, number> = { review: 2, rejected: 2, approved: 3 };

const HERO_LINE: Record<Stage, string> = {
  review: 'Sonuç gelince bildirim alırsın.',
  rejected: 'Reddedilen belgeyi yeniden yükle.',
  approved: 'Talep gönderip iş alabilirsin.',
};

function StatusView({ view, stage, refreshing, onRefresh }: StatusProps) {
  const router = useRouter();
  const texts = STAGES[stage];
  const uploaded = view.documents.filter((slot) => slot.current !== null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const header = (
    <DarkHero large title="Başvurun" backLabel="Ana sayfaya dön" onBack={back}>
      <View style={styles.heroRow}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={heroText.big}>
            {texts.title}
          </Text>
          <Text style={heroText.line}>{HERO_LINE[stage]}</Text>
        </View>
        <RingGauge
          value={STEP_OF[stage] / 3}
          size={96}
          stroke={10}
          color={stage === 'rejected' ? colors.danger : stage === 'approved' ? '#5BD08A' : colors.accent}
          track={colors.inkRaised}
          accessibilityLabel={`Adım ${STEP_OF[stage]} / 3`}>
          <Text style={styles.ringValue}>{STEP_OF[stage]}/3</Text>
          <Text style={styles.ringLabel}>adım</Text>
        </RingGauge>
      </View>
    </DarkHero>
  );

  return (
    <WizardLayout header={header} page={0} refreshing={refreshing} onRefresh={onRefresh}>
      <Text style={styles.lead}>{texts.body}</Text>
      <Section title="YOLCULUĞUN">
        <Journey view={view} stage={stage} />
      </Section>

      <Section title="BELGELERİN">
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
      </Section>

      {stage === 'rejected' ? (
        <View style={styles.action}>
          <PrimaryButton label="Belgeleri düzelt" onPress={() => router.replace('/belgeler')} />
        </View>
      ) : (
        <Meanwhile view={view} stage={stage} />
      )}
    </WizardLayout>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.section}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** "12 Ara\n14:05" */
const stamp = (iso: string) => dateTime(iso).replace(/ (\d{2}:\d{2})$/, '\n$1');

type IconComponent = typeof CheckIcon;

const REVIEW: Record<Stage, { tone: TimelineTone; body: string; icon: IconComponent }> = {
  review: { tone: 'accent', body: 'Belgelerin kontrol ediliyor. Sonuç burada ve bildirimlerde görünür.', icon: ClockIcon },
  rejected: { tone: 'accent', body: 'Bir belgen reddedildi; gerekçesi aşağıda.', icon: AlertIcon },
  approved: { tone: 'done', body: 'Belgelerin onaylandı.', icon: CheckIcon },
};

/** Şerit düğümündeki ikon. */
function icon(Icon: IconComponent) {
  return function NodeIcon(color: string) {
    return <Icon size={14} color={color} strokeWidth={2.6} />;
  };
}

function Journey({ view, stage }: { view: OnboardingView; stage: Stage }) {
  const names = view.documents.filter((slot) => slot.current !== null).map((slot) => WALLET_NAMES[slot.type]);
  const review = REVIEW[stage];
  const approved = stage === 'approved';
  return (
    <View>
      <TimelineRow
        tone="done"
        lineDone
        icon={icon(CheckIcon)}
        title="Hesap açıldı"
        body={`Telefonunu doğruladın, ${view.user.role === 'driver' ? 'şoför' : 'işveren'} olarak kaydoldun.`}
      />
      <TimelineRow
        tone="done"
        lineDone={approved}
        time={view.user.submittedAt ? stamp(view.user.submittedAt) : undefined}
        icon={icon(CheckIcon)}
        title="Belgeler yüklendi"
        body={names.length > 0 ? `${names.join(', ')} gönderildi.` : undefined}
      />
      <TimelineRow
        tone={review.tone}
        lineDone={approved}
        time={approved ? undefined : 'şimdi'}
        icon={icon(review.icon)}
        title="Yönetici incelemesi"
        body={review.body}
      />
      <TimelineRow
        tone={approved ? 'done' : 'pending'}
        last
        icon={icon(TruckIcon)}
        title="Hesabın aktif"
        body={view.user.role === 'driver' ? 'Talep gönderip iş alabilirsin.' : 'İlan verip şoför bulabilirsin.'}
      />
    </View>
  );
}

/** "Bu sırada": onay beklerken yapılabilecekler ve belge cüzdanı bağlantısı. */
function Meanwhile({ view, stage }: { view: OnboardingView; stage: Stage }) {
  const router = useRouter();
  const pending = view.documents.filter((slot) => slot.current?.status === 'pending').length;
  const optional = view.documents.filter((slot) => !slot.required && slot.current === null).map((slot) => `${WALLET_NAMES[slot.type]} isteğe bağlı`);
  const walletLine = [pending > 0 ? `${pending} belge inceleniyor` : 'Belgelerini gör', ...optional].join(' · ');
  const driver = view.user.role === 'driver';
  return (
    <Section title={stage === 'approved' ? 'ŞİMDİ' : 'BU SIRADA'}>
      {driver ? (
        <View style={styles.boxes}>
          <Box dark icon={<PinIcon size={22} color={colors.accent} />} title="Yük tercihlerin" body={stage === 'approved' ? 'Aracını ve bölgelerini gözden geçir' : 'Onay gelince hazır olsun'} href="/tercihler" />
          <Box icon={<EyeIcon size={22} color={colors.link} />} title="İlanlara göz at" body={stage === 'approved' ? 'Uygun yüke talep gönder' : 'İş alamazsın, bakabilirsin'} href="/pazar" />
        </View>
      ) : null}
      <Tappable accessibilityRole="button" accessibilityLabel={`Belge cüzdanım: ${walletLine}`} onPress={() => router.push('/belgelerim')} style={styles.wallet}>
        <View style={styles.walletIcon}>
          <FileIcon size={20} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.boxTitle}>Belge cüzdanım</Text>
          <Text style={styles.boxBody}>{walletLine}</Text>
        </View>
        <ChevronRightIcon size={18} color={colors.textMuted} />
      </Tappable>
      {stage === 'approved' ? (
        <View style={styles.action}>
          <PrimaryButton label="Ana sayfaya dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      ) : null}
    </Section>
  );
}

function Box({ icon, title, body, href, dark = false }: { icon: ReactNode; title: string; body: string; href: Href; dark?: boolean }) {
  const router = useRouter();
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`${title}: ${body}`} onPress={() => router.push(href)} style={[styles.box, dark && styles.boxDark]}>
      {icon}
      <View>
        <Text style={[styles.boxTitle, dark && styles.boxTitleDark]}>{title}</Text>
        <Text style={[styles.boxBody, dark && styles.boxBodyDark]}>{body}</Text>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  flex: { flex: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringValue: { fontSize: 22, fontWeight: '800', color: colors.inkText },
  ringLabel: { fontSize: 11, color: colors.inkMuted },
  lead: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  section: { marginTop: 22, marginBottom: 12, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  list: { borderRadius: 24, backgroundColor: colors.surface },
  item: { padding: 16, gap: 6 },
  itemDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
  history: { fontSize: 13, color: colors.textMuted },
  boxes: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  box: { flex: 1, minHeight: 118, padding: 16, borderRadius: 22, justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  boxDark: { backgroundColor: colors.ink, borderColor: colors.ink },
  boxTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  boxTitleDark: { color: colors.inkText },
  boxBody: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  boxBodyDark: { color: colors.inkMuted },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  walletIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  action: { marginTop: 20 },
});
