import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type DimensionValue } from 'react-native';

import { useReduceMotion } from './motion';
import { colors, radius } from './theme';

const SWEEP = 140;
const BARS: DimensionValue[] = ['60%', '85%', '40%'];

/**
 * Yükleniyor iskeleti (tasarım taslağı: "Yükleniyor iskeleti"): dönen ikon yerine gelecek kartların şekli, üzerinden
 * hafif bir parıltı geçer. Ekran okuyucu `label`'ı okur ("İlanlar yükleniyor" gibi).
 */
export function SkeletonList({ count = 3, label = 'Yükleniyor' }: { count?: number; label?: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );
}

function SkeletonCard() {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [sweep] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduce || width === 0) return;
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1300, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, width, sweep]);

  return (
    <View testID="skeleton-card" style={styles.card} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {BARS.map((w, i) => (
        <View key={i} style={[styles.bar, i === 0 && styles.barTitle, { width: w }]} />
      ))}
      {width > 0 && !reduce ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sweep,
            { transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-SWEEP, width] }) }] },
          ]}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.65)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  card: {
    overflow: 'hidden',
    gap: 8,
    padding: 16,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bar: { height: 12, borderRadius: radius.sm, backgroundColor: colors.border },
  barTitle: { height: 16 },
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0, width: SWEEP },
});
