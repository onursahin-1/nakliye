import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

import { motion, useReduceMotion } from './motion';
import { colors } from './theme';

type ToggleProps = {
  on: boolean;
  /** Ray genişliği ve yüksekliği; topuz 3 px boşlukla içine oturur. */
  width?: number;
  height?: number;
  trackOff?: string;
  trackOn?: string;
  thumbOff?: string;
  thumbOn?: string;
};

/**
 * Anahtarın görünen kısmı (tasarım taslağı: "Anahtar"). Topuz yaylanarak kayar, ray rengi birlikte değişir.
 * Dokunma ve erişilebilirlik (role="switch", checked) onu saran satırdadır; bu bileşen yalnızca çizer.
 * Renk yerel sürücüde canlandırılamadığı için hareket JS tarafındadır; tek değer, ucuz.
 */
export function Toggle({
  on,
  width = 46,
  height = 28,
  trackOff = colors.border,
  trackOn = colors.accent,
  thumbOff = colors.textSecondary,
  thumbOn = colors.accentText,
}: ToggleProps) {
  const reduce = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(on ? 1 : 0));

  useEffect(() => {
    if (reduce) progress.setValue(on ? 1 : 0);
    else Animated.spring(progress, { toValue: on ? 1 : 0, ...motion.slide, useNativeDriver: false }).start();
  }, [on, reduce, progress]);

  const thumb = height - 6;
  const travel = width - thumb - 6;
  return (
    <Animated.View
      testID="toggle-track"
      style={{
        width,
        height,
        borderRadius: height / 2,
        padding: 3,
        backgroundColor: progress.interpolate({ inputRange: [0, 1], outputRange: [trackOff, trackOn], extrapolate: 'clamp' }),
      }}>
      <Animated.View
        style={{
          width: thumb,
          height: thumb,
          borderRadius: thumb / 2,
          backgroundColor: progress.interpolate({ inputRange: [0, 1], outputRange: [thumbOff, thumbOn], extrapolate: 'clamp' }),
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }],
        }}
      />
    </Animated.View>
  );
}
