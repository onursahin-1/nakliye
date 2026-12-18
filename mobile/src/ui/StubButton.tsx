import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { Tappable } from './Tappable';
import { colors } from './theme';

type Props = {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  /** Sağdaki koyu koçan: bilgi ("+4 ilan") ya da ikinci bir düğme ("Profil ›"). */
  stub: ReactNode;
  /** Verilirse koçan ayrı bir düğmedir. */
  onStubPress?: () => void;
  stubLabel?: string;
  stubTestID?: string;
  /** Koçanın çentiklerinin rengi: düğmenin durduğu zemin. */
  ground?: string;
};

/** Yön 1 "koçanlı düğme": solda sarı ana eylem, kesik çizginin sağında koyu koçan. */
export function StubButton(props: Props) {
  const inactive = !!props.disabled || !!props.loading;
  const ground = props.ground ?? colors.background;
  return (
    <View style={styles.wrap}>
      <Tappable
        testID={props.testID}
        accessibilityRole="button"
        accessibilityLabel={props.accessibilityLabel ?? props.label}
        accessibilityState={{ disabled: inactive, busy: !!props.loading }}
        disabled={inactive}
        onPress={props.onPress}
        style={[styles.main, inactive && styles.mainOff]}>
        {props.loading ? <ActivityIndicator color={colors.accentText} /> : props.icon}
        <Text style={[styles.label, inactive && styles.labelOff]} numberOfLines={1}>
          {props.label}
        </Text>
      </Tappable>
      <StubPart {...props} ground={ground} />
    </View>
  );
}

function StubPart({ stub, onStubPress, stubLabel, stubTestID, ground }: Props & { ground: string }) {
  const notches = (
    <>
      <View style={[styles.notch, styles.notchTop, { backgroundColor: ground }]} />
      <View style={[styles.notch, styles.notchBottom, { backgroundColor: ground }]} />
    </>
  );
  if (!onStubPress) {
    return (
      <View style={styles.stub}>
        {notches}
        {stub}
      </View>
    );
  }
  return (
    <Tappable testID={stubTestID} accessibilityRole="button" accessibilityLabel={stubLabel} onPress={onStubPress} style={styles.stub}>
      {notches}
      {stub}
    </Tappable>
  );
}

/** Koçanın içindeki iki satır ("+4 ilan" / "2 değişiklik"). */
export function StubText({ title, sub, tone = 'plain' }: { title: string; sub?: string; tone?: 'plain' | 'live' }) {
  return (
    <View style={styles.stubText}>
      <Text style={[styles.stubTitle, tone === 'live' && styles.stubLive]} numberOfLines={1}>
        {title}
      </Text>
      {sub ? (
        <Text style={styles.stubSub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const HEIGHT = 60;
const NOTCH = 14;

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', height: HEIGHT, borderRadius: HEIGHT / 2, overflow: 'hidden' },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.accent },
  mainOff: { backgroundColor: colors.border },
  label: { fontSize: 17, fontWeight: '800', color: colors.accentText },
  labelOff: { color: colors.disabled },
  stub: {
    minWidth: 112,
    minHeight: HEIGHT,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: colors.inkMuted,
  },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  stubText: { alignItems: 'center' },
  stubTitle: { fontSize: 16, fontWeight: '800', color: colors.inkText },
  stubLive: { color: '#5BD08A' },
  stubSub: { fontSize: 12, color: colors.inkMuted },
});
