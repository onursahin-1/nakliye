import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';

/**
 * Uygulamanın ortak hareket ayarları (tasarım taslağı: "B · Canlı" basma yönü ve diğer animasyonlar).
 * Süreler kısa tutulur; yay (spring) hareketleri hafif taşar ve yerine oturur.
 */
export const motion = {
  /** Basılı tutulan buton, kart, çip: %92 ve 1 px aşağı. */
  pressScale: 0.92,
  pressDrop: 1,
  pressInMs: 80,
  /** Bırakınca belirgin zıplama. */
  release: { speed: 18, bounciness: 14 },
  /** Kayan gösterge, seçim zemini ve anahtar topuzu. */
  slide: { speed: 16, bounciness: 8 },
  /** Liste kartlarının sırayla belirmesi. */
  appearMs: 420,
  appearStaggerMs: 60,
  appearMaxDelayMs: 360,
  appearRise: 14,
} as const;

/** Telefonun "Hareketi azalt" ayarı: açıksa küçülme, kayma ve zıplama yerine yalnızca solma ya da anında değişim. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduce(value))
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      subscription?.remove();
    };
  }, []);
  return reduce;
}

/** Bir değeri yaylı olarak hedefe götürür; hareket azaltıldıysa anında atar. */
export function slideTo(value: Animated.Value, toValue: number, reduce: boolean, useNativeDriver = true) {
  if (reduce) {
    value.setValue(toValue);
    return;
  }
  Animated.spring(value, { toValue, ...motion.slide, useNativeDriver }).start();
}
