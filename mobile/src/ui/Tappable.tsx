import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { motion, useReduceMotion } from './motion';

/**
 * Basma efekti:
 * - `scale`: buton, kart, çip. Basınca %92'ye küçülüp 1 px iner, bırakınca belirgin zıplayarak geri gelir ("B · Canlı").
 * - `fade`: metin bağlantısı, tam genişlikte liste satırı, küçük simge. Küçülmesi tuhaf durur; solar.
 * - `none`: pencere dışına dokunup kapatma gibi görünmeyen alanlar.
 */
export type PressFeedback = 'scale' | 'fade' | 'none';

export type TappableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  feedback?: PressFeedback;
  /** Hafif titreşim. Belirtilmezse seçim denetimlerinde (sekme, radyo, anahtar, onay kutusu) "seçim" titreşimi verilir. */
  haptic?: 'selection' | 'none';
};

export const PRESSED_SCALE = motion.pressScale;
export const PRESSED_OPACITY = 0.55;

const SELECTION_ROLES = new Set(['tab', 'radio', 'switch', 'checkbox']);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Uygulamanın tüm dokunulabilir öğeleri için Pressable yerine kullanılır; aynı özellikleri alır.
 * Animasyon yerel sürücüde (native driver) çalışır, JavaScript meşgulken de akıcıdır.
 * "Hareketi azalt" açıksa küçülme yerine solma kullanılır.
 */
export function Tappable({
  feedback = 'scale',
  haptic,
  style,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  accessibilityRole,
  children,
  ...rest
}: TappableProps) {
  // Animasyon değeri ve türevleri bir kez oluşturulur (useRef.current'ı çizimde okumamak için useState).
  const [press] = useState(createPressAnimation);
  const { progress } = press;
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReduceMotion();
  const mode: PressFeedback = feedback === 'scale' && reduceMotion ? 'fade' : feedback;
  const wantsHaptic = haptic ? haptic === 'selection' : SELECTION_ROLES.has(accessibilityRole ?? '');

  const animate = (to: 0 | 1) => {
    if (mode === 'none') return;
    if (to === 1) {
      // Basış anında hızlı ve sekmeden; parmak altında hemen hissedilsin.
      Animated.timing(progress, { toValue: 1, duration: motion.pressInMs, useNativeDriver: true }).start();
    } else {
      // Bırakışta belirgin zıplama; solmada zıplama yok.
      Animated.spring(progress, { toValue: 0, ...(mode === 'scale' ? motion.release : { speed: 24, bounciness: 0 }), useNativeDriver: true }).start();
    }
  };

  const handlePressIn = (event: GestureResponderEvent) => {
    setPressed(true);
    animate(1);
    onPressIn?.(event);
  };
  const handlePressOut = (event: GestureResponderEvent) => {
    setPressed(false);
    animate(0);
    onPressOut?.(event);
  };
  const handlePress = (event: GestureResponderEvent) => {
    if (wantsHaptic && Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
    onPress?.(event);
  };

  const base = typeof style === 'function' ? style({ pressed }) : style;
  const { pressStyle, baseOpacity } = pressStyleFor(mode, base, press);
  // Öğenin kendi saydamlığı (pasif, kilitli, soluk) solmanın çarpanı olur; boyamadan önce güncellenir.
  useLayoutEffect(() => press.baseOpacity.setValue(baseOpacity), [press, baseOpacity]);

  return (
    <AnimatedPressable
      {...rest}
      accessibilityRole={accessibilityRole}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[base, pressStyle]}>
      {typeof children === 'function' ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}

function createPressAnimation() {
  const progress = new Animated.Value(0);
  const baseOpacity = new Animated.Value(1);
  return {
    progress,
    baseOpacity,
    scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, PRESSED_SCALE] }),
    drop: progress.interpolate({ inputRange: [0, 1], outputRange: [0, motion.pressDrop] }),
    opacity: Animated.multiply(progress.interpolate({ inputRange: [0, 1], outputRange: [1, PRESSED_OPACITY] }), baseOpacity),
  };
}

type PressAnimation = ReturnType<typeof createPressAnimation>;

/**
 * Basma stilini öğenin kendi stiliyle birleştirir; onun görünümünü ezmez:
 * - solma: öğenin kendi saydamlığıyla çarpılır (%40 soluk pasif buton basınca %22'ye iner, %100'e çıkmaz);
 * - küçülme: öğenin kendi dönüşümü (transform) varsa onun ardına eklenir.
 */
export function pressStyleFor(mode: PressFeedback, base: StyleProp<ViewStyle>, press: PressAnimation) {
  const flat = StyleSheet.flatten(base) ?? {};
  const baseOpacity = typeof flat.opacity === 'number' ? flat.opacity : 1;
  if (mode === 'scale') {
    const own = Array.isArray(flat.transform) ? flat.transform : [];
    return { baseOpacity, pressStyle: { transform: [...own, { translateY: press.drop }, { scale: press.scale }] } };
  }
  return { baseOpacity, pressStyle: mode === 'fade' ? { opacity: press.opacity } : null };
}

