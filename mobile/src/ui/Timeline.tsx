import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { Tappable } from './Tappable';
import { colors } from './theme';

/**
 * Düğüm türü: `accent` sarı dolu (yeni / şimdi), `done` yeşil dolu (bitti), `plain` beyaz çerçeveli (okunmuş),
 * `pending` soluk çerçeveli (henüz gelmedi).
 */
export type TimelineTone = 'accent' | 'done' | 'plain' | 'pending';

type RowProps = {
  /** Soldaki saat ya da tarih ("10:42", "12 Ara\n14:05", "şimdi"). */
  time?: string;
  tone: TimelineTone;
  /** Düğümün içindeki ikon; renk düğüm türüne göre verilir. */
  icon: (color: string) => ReactNode;
  title: string;
  body?: string;
  /** Son satırda düğümün altındaki çizgi çizilmez. */
  last?: boolean;
  /** Çizgi bir sonraki adıma kadar yeşil (yolculuğun geçilmiş kısmı). */
  lineDone?: boolean;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  children?: ReactNode;
};

const NODE = 30;

/** Yön 1 "yolculuk şeridi": solda saat, ortada düğüm ve dikey çizgi, sağda başlık ve açıklama. */
export function TimelineRow(props: RowProps) {
  const { tone } = props;
  const content = (
    <>
      <Text style={[styles.time, tone === 'accent' && styles.timeNow]}>{props.time ?? ''}</Text>
      <View style={styles.rail}>
        <View style={[styles.node, NODE_STYLE[tone]]}>{props.icon(ICON_COLOR[tone])}</View>
        {props.last ? null : <View style={[styles.line, props.lineDone && styles.lineDone]} />}
      </View>
      <View style={[styles.body, props.last && styles.bodyLast]}>
        <Text style={[styles.title, tone === 'pending' && styles.titlePending]}>{props.title}</Text>
        {props.body ? <Text style={styles.text}>{props.body}</Text> : null}
        {props.children}
      </View>
    </>
  );
  if (!props.onPress) {
    return (
      <View testID={props.testID} accessible={!!props.accessibilityLabel} accessibilityLabel={props.accessibilityLabel} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Tappable
      testID={props.testID}
      feedback="fade"
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.title}
      onPress={props.onPress}
      style={styles.row}>
      {content}
    </Tappable>
  );
}

const ICON_COLOR: Record<TimelineTone, string> = {
  accent: colors.accentText,
  done: colors.surface,
  plain: colors.link,
  pending: colors.textMuted,
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, minHeight: 44 },
  time: { width: 50, paddingTop: 6, fontSize: 13, lineHeight: 17, fontWeight: '700', color: colors.textMuted, textAlign: 'right' },
  timeNow: { color: colors.link },
  rail: { width: NODE, alignItems: 'center' },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, marginVertical: 2, backgroundColor: colors.border },
  lineDone: { backgroundColor: colors.success },
  body: { flex: 1, paddingTop: 4, paddingBottom: 20, gap: 3 },
  bodyLast: { paddingBottom: 4 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  titlePending: { color: colors.textMuted },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});

const NODE_STYLE = StyleSheet.create({
  accent: { backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.accentSoft },
  done: { backgroundColor: colors.success },
  plain: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.inputBorder },
  pending: { backgroundColor: colors.background, borderWidth: 1.5, borderColor: colors.inputBorder },
});

/** Şeridin bölüm başlığı ("BUGÜN", "DÜN"); sağında isteğe bağlı bir öğe. */
export function TimelineSection({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <View style={sectionStyles.row}>
      <Text accessibilityRole="header" style={sectionStyles.label}>
        {label}
      </Text>
      {right}
    </View>
  );
}

const sectionStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: 4 },
  label: { flex: 1, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
});
