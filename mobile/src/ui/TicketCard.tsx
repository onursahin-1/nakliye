import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/ui/Text';

import { TruckSolidIcon } from './icons';
import { colors, radius } from './theme';
import { Tappable } from '@/ui/Tappable';

export type TicketStop = { code: string; place: string };

type Props = {
  testID?: string;
  accessibilityLabel: string;
  /** Yoksa bilet dokunulmaz bir özet olarak çizilir (ilan detayının başı). */
  onPress?: () => void;
  from: TicketStop;
  to: TicketStop;
  /** Sol üstteki vurgulu yazı ("12 km yakında", "Yanıt bekliyor"). */
  note?: string;
  badge?: string;
  /** Sağ üstteki zaman ("Yarın 08:00"). */
  when?: string;
  /** Kodların altında, ortada (mesafe). */
  middle?: string;
  /** En alttaki kalın satır (yük türü · ağırlık · dorse). */
  line?: string;
  /** Sağdaki koçan: küçük başlık, tutar, alt satır. */
  stub: { kicker?: string; amount: string; sub?: string };
  /** Sarı koçan (öne çıkan ilan) ya da koyu bilet (aktif iş). */
  tone?: 'plain' | 'highlight' | 'dark';
  dimmed?: boolean;
  children?: ReactNode;
};

/**
 * Bilet biçimli kart: solda BUR → ANK kodları ve kesik çizgide kamyon, sağda kesik çizgiyle ayrılmış koçanda tutar.
 * Yük pazarındaki ilanlar ve şoförün talepleri bununla gösterilir.
 */
export function TicketCard(props: Props) {
  const tone = props.tone ?? 'plain';
  const dark = tone === 'dark';
  const content = (
    <>
      <View style={[styles.main, dark && styles.mainDark]}>
        <TicketTop note={props.note} badge={props.badge} when={props.when} dark={dark} />
        <TicketRoute from={props.from} to={props.to} middle={props.middle} dark={dark} />
        <TicketLine line={props.line} dark={dark} />
        {props.children}
      </View>
      <TicketStub stub={props.stub} tone={tone} />
    </>
  );
  if (!props.onPress) {
    return (
      <View testID={props.testID} accessible accessibilityLabel={props.accessibilityLabel} style={[styles.ticket, props.dimmed && styles.dimmed]}>
        {content}
      </View>
    );
  }
  return (
    <Tappable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      onPress={props.onPress}
      style={[styles.ticket, props.dimmed && styles.dimmed]}>
      {content}
    </Tappable>
  );
}

const ink = (dark: boolean) => (dark ? colors.inkText : colors.text);
const muted = (dark: boolean) => (dark ? colors.inkMuted : colors.textMuted);

function TicketTop({ note, badge, when, dark }: { note?: string; badge?: string; when?: string; dark: boolean }) {
  if (!note && !when && !badge) return null;
  return (
    <View style={styles.top}>
      {note ? (
        <Text style={[styles.note, dark && styles.noteDark]} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
      {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      <View style={styles.flex} />
      {when ? <Text style={[styles.when, { color: muted(dark) }]}>{when}</Text> : null}
    </View>
  );
}

function TicketRoute({ from, to, middle, dark }: { from: TicketStop; to: TicketStop; middle?: string; dark: boolean }) {
  const line = [styles.dashLine, dark && styles.dashLineDark];
  const place = [styles.place, { color: muted(dark) }];
  return (
    <>
      <View style={styles.codes}>
        <Text style={[styles.code, { color: ink(dark) }]} numberOfLines={1}>
          {from.code}
        </Text>
        <View style={styles.dash}>
          <View style={line} />
          <View style={[styles.truck, dark && styles.truckDark]}>
            <TruckSolidIcon size={18} color={dark ? colors.accentText : colors.ink} />
          </View>
          <View style={line} />
        </View>
        <Text style={[styles.code, { color: ink(dark) }]} numberOfLines={1}>
          {to.code}
        </Text>
      </View>
      <View style={styles.places}>
        <Text style={place} numberOfLines={1}>
          {from.place}
        </Text>
        {middle ? <Text style={[place, styles.center]}>{middle}</Text> : null}
        <Text style={[place, styles.right]} numberOfLines={1}>
          {to.place}
        </Text>
      </View>
    </>
  );
}

function TicketLine({ line, dark }: { line?: string; dark: boolean }) {
  if (!line) return null;
  return (
    <Text style={[styles.line, { color: ink(dark) }]} numberOfLines={2}>
      {line}
    </Text>
  );
}

function TicketStub({ stub, tone }: { stub: Props['stub']; tone: NonNullable<Props['tone']> }) {
  const on = tone !== 'plain';
  return (
    <View style={[styles.stub, on && styles.stubOn]}>
      <View style={[styles.notch, styles.notchTop]} />
      <View style={[styles.notch, styles.notchBottom]} />
      {stub.kicker ? <Text style={[styles.kicker, on && styles.kickerOn]}>{stub.kicker}</Text> : null}
      <Text style={[styles.amount, stub.amount.length > 8 && styles.amountLong]} numberOfLines={1} adjustsFontSizeToFit>
        {stub.amount}
      </Text>
      {stub.sub ? <Text style={[styles.sub, on && styles.subOn]}>{stub.sub}</Text> : null}
    </View>
  );
}

const NOTCH = 18;

const styles = StyleSheet.create({
  ticket: { minHeight: 96, flexDirection: 'row', borderRadius: radius.sheet - 4, overflow: 'hidden' },
  dimmed: { opacity: 0.78 },
  flex: { flex: 1 },
  main: { flex: 1, paddingHorizontal: 16, paddingVertical: 14, gap: 6, backgroundColor: colors.surface },
  mainDark: { backgroundColor: colors.ink },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: colors.link },
  noteDark: { color: colors.accent, letterSpacing: 1.2 },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    color: colors.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  when: { fontSize: 12 },
  codes: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  code: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  dash: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dashLine: { flex: 1, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  dashLineDark: { borderColor: colors.inkRaised },
  truck: { alignItems: 'center', justifyContent: 'center' },
  truckDark: { width: 30, height: 22, borderRadius: 11, backgroundColor: colors.accent },
  places: { flexDirection: 'row', gap: 8 },
  place: { flex: 1, fontSize: 13 },
  center: { textAlign: 'center' },
  right: { textAlign: 'right' },
  line: { marginTop: 2, fontSize: 14, fontWeight: '700' },
  stub: {
    width: 104,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: colors.border,
    backgroundColor: '#F7F7F4',
  },
  stubOn: { backgroundColor: colors.accent, borderLeftColor: 'rgba(36,39,44,0.25)' },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.background },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  kickerOn: { color: colors.accentText },
  amount: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  /** Web'de adjustsFontSizeToFit çalışmadığı için uzun tutar baştan küçük yazılır. */
  amountLong: { fontSize: 15 },
  sub: { fontSize: 12, color: colors.textMuted },
  subOn: { color: colors.accentText },
});
