import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { BackButton } from '@/ui/components';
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

type HeaderProps = { step: number; title: string; subtitle?: string; backLabel: string; onBack: () => void };

/** Geri düğmesi, "Yeni ilan · 2 / 5", adların yazdığı ilerleme çubuğu ve adım sorusu. */
export function StepHeader({ step, title, subtitle, backLabel, onBack }: HeaderProps) {
  const total = STEP_NAMES.length;
  return (
    <View style={styles.header}>
      <TopBar title="Yeni ilan" backLabel={backLabel} onBack={onBack} right={`${step + 1} / ${total}`} />
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Adım ${step + 1} / ${total}: ${STEP_NAMES[step]}`}
        accessibilityValue={{ min: 1, max: total, now: step + 1 }}
        style={styles.steps}>
        {STEP_NAMES.map((name, i) => (
          <View key={name} style={styles.stepCell}>
            <View style={[styles.stepBar, i <= step && styles.stepBarOn]} />
            <Text style={[styles.stepName, i < step && styles.stepNameDone, i === step && styles.stepNameOn]} numberOfLines={1}>
              {name}
            </Text>
          </View>
        ))}
      </View>
      <View>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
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
  header: { gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  topRight: { width: 44, textAlign: 'right', fontSize: 14, color: colors.textMuted },
  steps: { flexDirection: 'row', gap: 6 },
  stepCell: { flex: 1, gap: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: colors.border },
  stepBarOn: { backgroundColor: colors.accent },
  stepName: { fontSize: 12, color: colors.disabled },
  stepNameDone: { color: colors.textSecondary },
  stepNameOn: { color: colors.text, fontWeight: '700' },
  title: { marginTop: 4, fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 34, color: colors.text },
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
