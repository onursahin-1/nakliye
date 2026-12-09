import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

/** Bir satırın yüksekliği; çarkta beş satır görünür, seçili olan ortadadır. */
export const WHEEL_ROW = 44;
const VISIBLE = 5;
const SETTLE_MS = 120;

type Props = {
  /** Ekran okuyucu ve testler için: "Başlangıç saati". */
  label: string;
  values: string[];
  index: number;
  onChange: (index: number) => void;
};

const clamp = (i: number, max: number) => Math.min(max, Math.max(0, i));

/**
 * iOS alarm saatindeki gibi kaydırmalı çark. Kaydırma bırakılınca en yakın satıra oturur;
 * bir satıra dokunmak da onu seçer. Ortadan uzaklaştıkça satırlar küçülür, solar ve eğilir.
 */
export function Wheel({ label, values, index, onChange }: Props) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Kaydırılırken ortadaki satır; parmak kalkınca seçim (index) esas alınır.
  const [scrolling, setScrolling] = useState<number | null>(null);
  const live = scrolling ?? index;
  const max = values.length - 1;

  const scrollTo = (i: number, animated: boolean) => scroll.current?.scrollTo({ x: 0, y: i * WHEEL_ROW, animated });

  // Seçim dışarıdan değişince (ör. sayfa yeniden açılınca) çark o satıra gelir.
  useEffect(() => {
    scroll.current?.scrollTo({ x: 0, y: index * WHEEL_ROW, animated: false });
  }, [index]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const settle = (y: number) => {
    const i = clamp(Math.round(y / WHEEL_ROW), max);
    if (Math.abs(y - i * WHEEL_ROW) > 1) scrollTo(i, true);
    setScrolling(null);
    if (i !== index) onChange(i);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    setScrolling(clamp(Math.round(y / WHEEL_ROW), max));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), SETTLE_MS);
  };

  const pick = (i: number) => {
    scrollTo(i, true);
    setScrolling(null);
    onChange(i);
  };

  return (
    <View style={styles.wheel}>
      <ScrollView
        ref={scroll}
        testID={`wheel-${label}`}
        contentOffset={{ x: 0, y: index * WHEEL_ROW }}
        onLayout={() => scrollTo(index, false)}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={WHEEL_ROW}
        decelerationRate="fast"
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {values.map((value, i) => (
          <WheelItem key={value} label={`${label} ${value}`} value={value} offset={i - live} selected={i === index} onPress={() => pick(i)} />
        ))}
      </ScrollView>
    </View>
  );
}

const SIZES = [28, 22, 18];
const COLORS = [colors.text, colors.textMuted, colors.disabled];
const OPACITY = [1, 0.75, 0.45, 0.2];

function WheelItem({ label, value, offset, selected, onPress }: { label: string; value: string; offset: number; selected: boolean; onPress: () => void }) {
  const d = Math.min(Math.abs(offset), 3);
  const tilt = Math.max(-60, Math.min(60, -offset * 22));
  return (
    <Tappable
      feedback="none"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.item, { opacity: OPACITY[d], transform: [{ perspective: 300 }, { rotateX: `${tilt}deg` }] }]}>
      <Text style={[styles.text, { fontSize: SIZES[Math.min(d, 2)], color: COLORS[Math.min(d, 2)] }, d === 0 && styles.bold]}>{value}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  wheel: { width: 64, height: WHEEL_ROW * VISIBLE },
  content: { paddingVertical: WHEEL_ROW * 2 },
  item: { height: WHEEL_ROW, alignItems: 'center', justifyContent: 'center' },
  text: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  bold: { fontWeight: '700' },
});
