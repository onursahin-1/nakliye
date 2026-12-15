import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { BackButton } from '@/ui/components';
import { ChevronLeftIcon, TruckSolidIcon } from '@/ui/icons';
import { StatusShade } from '@/ui/StatusShade';
import { colors, radius } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

/** İlan formu ve ilan detayının ortak parçaları (tasarım: pano 23–29). */

export const STEP_NAMES = ['Güzergah', 'Zaman', 'Yük', 'Navlun', 'Kontrol'];

type LayoutProps = { children: ReactNode; footer?: ReactNode };

/** Kaydırılan içerik ve ekranın altında sabit duran düğme alanı. */
export function FormLayout({ children, footer }: LayoutProps) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          testID="screen-scroll"
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * İlan formunun düzeni: en üstte kenardan kenara koyu başlık, altında kaydırılan adım içeriği,
 * en altta sabit düğme alanı (tasarım: B3 "koyu bilet").
 */
type WizardProps = LayoutProps & {
  header: ReactNode;
  page: number;
  /** Verilirse ekran aşağı çekilerek yenilenir (başvuru durumu). */
  onRefresh?: () => void;
  refreshing?: boolean;
};

export function WizardLayout({ header, children, footer, page, onRefresh, refreshing = false }: WizardProps) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Adım değişince yeni adım en üstten, bilet görünür hâlde açılır.
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page]);
  return (
    <View style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          ref={scroll}
          testID="screen-scroll"
          style={styles.flex}
          contentContainerStyle={styles.wizardContent}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {header}
          <View style={styles.wizardBody}>{children}</View>
        </ScrollView>
        {footer ? (
          <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.wizardFooter}>
            {footer}
          </SafeAreaView>
        ) : null}
      </KeyboardAvoidingView>
      <StatusShade color={colors.ink} />
    </View>
  );
}

export type TicketEnd = { code: string; place: string };
export type TicketPreviewData = { from: TicketEnd | null; to: TicketEnd | null; middle?: string; freight?: string };

type HeaderProps = { step: number; backLabel: string; onBack: () => void; ticket: TicketPreviewData };

/** Koyu başlık: geri düğmesi, "2 / 5 · Zaman", ilerleme çizgileri ve şoförlerin göreceği canlı bilet. */
export function StepHeader({ step, backLabel, onBack, ticket }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const total = STEP_NAMES.length;
  return (
    <View style={[styles.dark, { paddingTop: insets.top + 12 }]}>
      <Waves />
      <View style={styles.darkTop}>
        <Tappable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hitSlop={8} style={styles.darkBack}>
          <ChevronLeftIcon size={22} color={colors.inkText} />
        </Tappable>
        <Text style={styles.darkTitle}>Yeni ilan</Text>
        <Text style={styles.darkStep}>
          {step + 1} / {total} · {STEP_NAMES[step]}
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Adım ${step + 1} / ${total}: ${STEP_NAMES[step]}`}
        accessibilityValue={{ min: 1, max: total, now: step + 1 }}
        style={styles.steps}>
        {STEP_NAMES.map((name, i) => (
          <View key={name} style={[styles.darkBar, i <= step && styles.stepBarOn]} />
        ))}
      </View>
      <TicketPreview ticket={ticket} />
    </View>
  );
}

/** Adımın sorusu ("Ne zaman?") ve isteğe bağlı alt satırı. */
export function StepTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** Form doldukça dolan bilet: seçilmeyen yer "?" ile, navlun girilmediyse "—" ile görünür. */
function TicketPreview({ ticket }: { ticket: TicketPreviewData }) {
  const { from, to, middle, freight } = ticket;
  return (
    <View accessible accessibilityLabel={ticketLabel(ticket)} style={styles.ticket}>
      <View style={styles.ticketMain}>
        <View style={styles.ticketCodes}>
          <TicketCode end={from} />
          <View style={styles.ticketDash} />
          <TruckSolidIcon size={16} color={colors.ink} />
          <View style={styles.ticketDash} />
          <TicketCode end={to} />
        </View>
        <TicketPlaces from={from} to={to} middle={middle} />
      </View>
      <View style={styles.ticketStub}>
        <Text style={styles.stubKicker}>NAVLUN</Text>
        <Text style={[styles.stubAmount, freight ? styles.stubAmountOn : null]} numberOfLines={1} adjustsFontSizeToFit>
          {freight ?? '—'}
        </Text>
      </View>
    </View>
  );
}

function ticketLabel({ from, to, middle, freight }: TicketPreviewData): string {
  const route = `${from ? from.place : 'yükleme yeri seçilmedi'} → ${to ? to.place : 'teslim yeri seçilmedi'}`;
  return `Şoförlerin göreceği bilet: ${route}${middle ? `, ${middle}` : ''}, navlun ${freight ?? 'girilmedi'}`;
}

function TicketPlaces({ from, to, middle }: Omit<TicketPreviewData, 'freight'>) {
  return (
    <View style={styles.ticketPlaces}>
      <Text style={styles.ticketPlace} numberOfLines={1}>
        {from?.place ?? 'Yükleme yeri'}
      </Text>
      {middle ? <Text style={styles.ticketMiddle}>{middle}</Text> : null}
      <Text style={[styles.ticketPlace, styles.right]} numberOfLines={1}>
        {to?.place ?? 'Teslim yeri'}
      </Text>
    </View>
  );
}

function TicketCode({ end }: { end: TicketEnd | null }) {
  if (end) return <Text style={styles.ticketCode}>{end.code}</Text>;
  return <Text style={[styles.ticketCode, styles.ticketUnknown]}>?</Text>;
}

/** Başlıktaki ince eş yükselti çizgileri (ana ekrandaki harita dokusunun koyu hâli). */
function Waves() {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden>
      {[60, 130, 200, 270].map((y) => (
        <Path key={y} d={`M-10 ${y} C 80 ${y - 28}, 160 ${y + 26}, 250 ${y - 6} S 360 ${y - 28}, 400 ${y - 8}`} stroke={colors.accent} strokeOpacity={0.1} strokeWidth={1.5} fill="none" />
      ))}
    </Svg>
  );
}

export function TopBar({ title, backLabel, onBack, right }: { title: string; backLabel: string; onBack: () => void; right?: string }) {
  return (
    <View style={styles.topBar}>
      <BackButton label={backLabel} onPress={onBack} />
      <Text style={styles.topTitle}>{title}</Text>
      <Text style={styles.topRight}>{right ?? ''}</Text>
    </View>
  );
}

/** Büyük harfli küçük bölüm başlığı; sağında isteğe bağlı "Düzenle" bağlantısı. */
export function SectionTitle({ children, action, actionLabel, onAction }: { children: string; action?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{children}</Text>
      {action && onAction ? (
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={actionLabel ?? action} onPress={onAction} hitSlop={10} style={styles.action}>
          <Text style={styles.actionText}>{action}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

export function Card({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return <View style={[styles.card, danger && styles.cardDanger]}>{children}</View>;
}

/** Yükleme (A) ve teslim (B) işareti. */
export function Mark({ kind, size = 32 }: { kind: 'A' | 'B'; size?: number }) {
  const b = kind === 'B';
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.31 }, b && styles.markB]}>
      <Text style={[styles.markText, b && styles.markTextB]}>{kind}</Text>
    </View>
  );
}

export type TimelineStop = { title: string; address: string; when: string };

/** A ve B'yi kesik çizgiyle bağlayan özet (Kontrol adımı ve ilan detayı). */
export function RouteTimeline({ pickup, delivery, middle }: { pickup: TimelineStop; delivery: TimelineStop; middle: string }) {
  return (
    <View>
      <View style={styles.tlRow}>
        <View style={styles.rail}>
          <Mark kind="A" size={28} />
          <View style={styles.dashed} />
        </View>
        <View style={styles.stopText}>
          <StopLines stop={pickup} />
          <Text style={styles.middle}>{middle}</Text>
        </View>
      </View>
      <View style={styles.tlRow}>
        <View style={styles.rail}>
          <Mark kind="B" size={28} />
        </View>
        <View style={styles.stopText}>
          <StopLines stop={delivery} />
        </View>
      </View>
    </View>
  );
}

function StopLines({ stop }: { stop: TimelineStop }) {
  return (
    <View style={styles.lines}>
      <Text style={styles.stopTitle}>{stop.title}</Text>
      <Text style={styles.stopAddress}>{stop.address}</Text>
      <Text style={styles.stopWhen}>{stop.when}</Text>
    </View>
  );
}

/** Sol tarafta ad, sağda değer. */
export function Row({ label, value, strong = false, tone }: { label: string; value: string; strong?: boolean; tone?: 'success' }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.rowLabelStrong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowValueStrong, tone === 'success' && styles.success]}>{value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

/** Türkçe büyük/küçük harf ve şapka farkını gözetmeden arar ("istanbul" → "İstanbul"). */
export function normalizeSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u')
    .trim();
}

export const listingStyles = StyleSheet.create({
  muted: { fontSize: 13, color: colors.textMuted },
  hint: { marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  input: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
  },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  wizardContent: { flexGrow: 1, paddingBottom: 28 },
  wizardBody: { paddingHorizontal: 20, paddingTop: 22 },
  wizardFooter: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.background },
  dark: { paddingHorizontal: 20, paddingBottom: 22, gap: 14, backgroundColor: colors.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  darkTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  darkBack: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.inkRaised, alignItems: 'center', justifyContent: 'center' },
  darkTitle: { flex: 1, fontSize: 17, color: colors.inkMuted },
  darkStep: { fontSize: 14, fontWeight: '700', color: colors.accent },
  darkBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.inkRaised },
  ticket: { flexDirection: 'row', borderRadius: radius.xl, overflow: 'hidden' },
  ticketMain: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 4, backgroundColor: colors.surface },
  ticketCodes: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ticketCode: { fontSize: 24, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  ticketUnknown: { paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.accentSoft, color: colors.link },
  ticketDash: { flex: 1, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  ticketPlaces: { flexDirection: 'row', gap: 6 },
  ticketPlace: { flex: 1, fontSize: 12, color: colors.textMuted },
  ticketMiddle: { fontSize: 12, fontWeight: '700', color: colors.link },
  right: { textAlign: 'right' },
  ticketStub: { width: 88, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: colors.inkRaised, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: colors.ink },
  stubKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.inkMuted },
  stubAmount: { fontSize: 16, fontWeight: '800', color: colors.disabled },
  stubAmountOn: { color: colors.accent },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  topRight: { width: 44, textAlign: 'right', fontSize: 14, color: colors.textMuted },
  steps: { flexDirection: 'row', gap: 6 },
  stepBarOn: { backgroundColor: colors.accent },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38, color: colors.text },
  subtitle: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  sectionRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textSecondary },
  action: { minHeight: 32, justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600', color: colors.link },
  card: { padding: 18, gap: 10, borderRadius: radius.sheet - 4, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardDanger: { borderColor: colors.danger },
  mark: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  markB: { backgroundColor: colors.ink },
  markText: { fontSize: 14, fontWeight: '800', color: colors.accentText },
  markTextB: { color: colors.inkText },
  tlRow: { flexDirection: 'row' },
  rail: { width: 28, alignItems: 'center', marginRight: 12 },
  dashed: { flex: 1, width: 0, marginVertical: 4, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  stopText: { flex: 1 },
  lines: { gap: 2 },
  stopTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  stopAddress: { fontSize: 14, color: colors.textSecondary },
  stopWhen: { fontSize: 14, color: colors.textMuted },
  middle: { paddingTop: 8, paddingBottom: 12, fontSize: 13, color: colors.info },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { fontSize: 15, color: colors.textMuted },
  rowLabelStrong: { fontSize: 16, fontWeight: '600', color: colors.text },
  rowValue: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: colors.text, textAlign: 'right' },
  rowValueStrong: { fontSize: 16, fontWeight: '700' },
  success: { color: colors.success },
  divider: { height: 1, backgroundColor: colors.border },
});
