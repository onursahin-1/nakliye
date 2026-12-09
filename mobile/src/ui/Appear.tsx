import { useEffect, useState, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { motion, useReduceMotion } from './motion';

/**
 * Liste kartını belirerek ve hafifçe yukarı kayarak gösterir (tasarım taslağı: "Liste girişi").
 * `index` sıradaki yeri: kartlar 60 ms arayla gelir, en çok 360 ms beklenir (uzun listede sonuncular bekletilmez).
 * Yalnızca ilk çizimde oynar; liste yenilenince yerinde duran kart yeniden oynamaz.
 */
export function Appear({ index = 0, children }: { index?: number; children: ReactNode }) {
  const reduce = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: motion.appearMs,
      delay: Math.min(index * motion.appearStaggerMs, motion.appearMaxDelayMs),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
    // Yalnızca ilk çizimde: sıra değişince yeniden oynamasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.appearRise, 0] }) }],
      }}>
      {children}
    </Animated.View>
  );
}
