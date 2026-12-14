import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from './theme';

type Props = {
  /** 0–1 arası doluluk. */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  /** Halkanın ortası (puan, "2/3 adım"). */
  children?: ReactNode;
  accessibilityLabel?: string;
};

/** Yön 1 halka göstergesi: saat yönünde, tepeden başlayarak dolan yay. */
export function RingGauge({ value, size = 72, stroke = 8, color = colors.accent, track = colors.border, children, accessibilityLabel }: Props) {
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, value)) * length;
  return (
    <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={{ width: size, height: size }}>
      <Svg width={size} height={size} aria-hidden>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
