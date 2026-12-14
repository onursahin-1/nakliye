import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { Tappable } from './Tappable';
import { colors } from './theme';

export type TicketAction = { label: string; onPress: () => void; testID?: string; accessibilityLabel?: string; primary?: boolean };

type Props = {
  testID?: string;
  /** Sol üstteki küçük başlık ("TEKLİF · EGE TARIM"). */
  kicker: string;
  kickerTone?: 'accent' | 'info';
  children: ReactNode;
  actions: TicketAction[];
  /** Sağdaki sarı koçan. */
  stub: ReactNode;
  width?: number;
};

/**
 * Yön 1 "seni bekleyen" eylem bileti: koyu başlığın içinde yatay kayan, açık gövdeli ve sarı koçanlı kart.
 * Bildirimlerde ve uygun şoförlerde kullanılır.
 */
export function ActionTicket({ testID, kicker, kickerTone = 'accent', children, actions, stub, width = 300 }: Props) {
  return (
    <View testID={testID} style={[styles.ticket, { width }]}>
      <View style={styles.main}>
        <Text style={[styles.kicker, kickerTone === 'info' && styles.kickerInfo]} numberOfLines={1}>
          {kicker}
        </Text>
        {children}
        <View style={styles.actions}>
          {actions.map((action) => (
            <Tappable
              key={action.label}
              testID={action.testID}
              accessibilityRole="button"
              accessibilityLabel={action.accessibilityLabel ?? action.label}
              onPress={action.onPress}
              style={[styles.action, action.primary ? styles.actionPrimary : styles.actionPlain]}>
              <Text style={[styles.actionText, action.primary && styles.actionTextPrimary]} numberOfLines={1}>
                {action.label}
              </Text>
            </Tappable>
          ))}
        </View>
      </View>
      <View style={styles.stub}>
        <View style={[styles.notch, styles.notchTop]} />
        <View style={[styles.notch, styles.notchBottom]} />
        {stub}
      </View>
    </View>
  );
}

/** Koçandaki küçük başlık ve kalın değer. */
export function ActionStub({ kicker, value }: { kicker?: string; value?: string }) {
  return (
    <View style={styles.stubText}>
      {kicker ? <Text style={styles.stubKicker}>{kicker}</Text> : null}
      {value ? (
        <Text style={styles.stubValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
      ) : null}
    </View>
  );
}

const NOTCH = 16;

const styles = StyleSheet.create({
  ticket: { flexDirection: 'row', borderRadius: 22, overflow: 'hidden' },
  main: { flex: 1, padding: 14, gap: 6, backgroundColor: colors.inkText },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.link },
  kickerInfo: { color: colors.info },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  action: { flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actionPrimary: { backgroundColor: colors.ink },
  actionPlain: { borderWidth: 1.5, borderColor: colors.ink },
  actionText: { fontSize: 14, fontWeight: '700', color: colors.text },
  actionTextPrimary: { color: colors.inkText },
  stub: {
    width: 88,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: 'rgba(36,39,44,0.3)',
  },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.ink },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  stubText: { alignItems: 'center', gap: 2 },
  stubKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: colors.accentText, textAlign: 'center' },
  stubValue: { fontSize: 17, fontWeight: '800', color: colors.accentText },
});
