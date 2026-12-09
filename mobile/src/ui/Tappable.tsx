import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/**
 * Basma efekti:
 * - `scale`: buton, kart, çip. Basınca hafifçe küçülür, bırakınca yaylanarak geri gelir (iOS / Material 3 hissi).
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

/** Basılı ölçek. Küçük farklar daha modern durur; büyük kartta bile göze batmaz. */
export const PRESSED_SCALE = 0.96;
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
  const [{ progress, scale, opacity }] = useState(createPressAnimation);
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReduceMotion();
  const mode: PressFeedback = feedback === 'scale' && reduceMotion ? 'fade' : feedback;
  const wantsHaptic = haptic ? haptic === 'selection' : SELECTION_ROLES.has(accessibilityRole ?? '');

  const animate = (to: 0 | 1) => {
    if (mode === 'none') return;
    if (to === 1) {
      // Basış anında hızlı ve sekmeden; parmak altında hemen hissedilsin.
      Animated.timing(progress, { toValue: 1, duration: 90, useNativeDriver: true }).start();
    } else {
      // Bırakışta hafif yaylanma.
      Animated.spring(progress, { toValue: 0, speed: 24, bounciness: mode === 'scale' ? 8 : 0, useNativeDriver: true }).start();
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

  const pressStyle = mode === 'scale' ? { transform: [{ scale }] } : mode === 'fade' ? { opacity } : null;
  const base = typeof style === 'function' ? style({ pressed }) : style;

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
  return {
    progress,
    scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, PRESSED_SCALE] }),
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, PRESSED_OPACITY] }),
  };
}

function useReduceMotion() {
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
