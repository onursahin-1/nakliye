import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, type TextInputProps, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput, Text } from '@/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertIcon, CheckIcon, ChevronLeftIcon, LockIcon } from './icons';
import { useReduceMotion } from './motion';
import { colors, radius, shadow } from './theme';
import { Tappable } from './Tappable';

/**
 * Kayıt akışı ekranlarının ortak iskeleti.
 * - Klavye açılınca içerik yukarı kayar; alttaki ana düğme klavyenin arkasında kalmaz.
 * - Boş bir yere dokunmak veya ekranı aşağı sürüklemek klavyeyi kapatır
 *   (iOS'un sayı klavyesinde "Bitti" tuşu olmadığı için gerekli).
 * - Küçük ekranlarda içerik kaydırılabilir.
 */
type ScreenProps = {
  children: ReactNode;
  /** Verilirse ekran aşağı çekilerek yenilenebilir. */
  onRefresh?: () => void;
  refreshing?: boolean;
};

export function Screen({ children, onRefresh, refreshing = false }: ScreenProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          testID="screen-scroll"
          style={styles.flex}
          contentContainerStyle={styles.screen}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined
          }>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Kayıt adımı göstergesi (1/4 … 4/4). */
export function ProgressSteps({ current, total = 4 }: { current: number; total?: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Kayıt adımı ${current} / ${total}`}
      accessibilityValue={{ min: 1, max: total, now: current }}
      style={styles.progress}>
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.progressSegment, index < current && styles.progressSegmentDone]} />
      ))}
    </View>
  );
}

export function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.back} hitSlop={8}>
      <ChevronLeftIcon size={20} color={colors.text} />
    </Tappable>
  );
}

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** İşlem başarılı: buton yeşil daireye dönüşür, onay işareti zıplayarak çıkar (tasarım taslağı: "Gönderme onayı"). */
  done?: boolean;
  /** Bittiğinde ekran okuyucunun okuyacağı metin ("Talep gönderildi" gibi). */
  doneLabel?: string;
};

export function PrimaryButton({ label, onPress, disabled = false, loading = false, done = false, doneLabel }: PrimaryButtonProps) {
  if (done) return <DoneMark label={doneLabel ?? label} />;
  const inactive = disabled || loading;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.primary, inactive && styles.primaryDisabled]}>
      {loading ? (
        <ActivityIndicator color={colors.accentText} />
      ) : (
        <Text style={[styles.primaryText, inactive && styles.primaryTextDisabled]}>{label}</Text>
      )}
    </Tappable>
  );
}

/** Onay dairesinin ekranda kalma süresi; ardından ekran yeni durumuna (ör. "Talebin iletildi") geçer. */
export const SUCCESS_HOLD_MS = 1100;

/**
 * Başarılı bir gönderimden sonra onay animasyonunun bitmesini bekletmek için: `celebrate(key)` çağrılınca
 * `SUCCESS_HOLD_MS` boyunca `key` döner, sonra `null`. Ekran bu sürede eski bölümü (`done` butonu) göstermeye devam
 * eder. `key` hangi öğenin gönderildiğini söyler (ör. teklif verilen şoför); tek öğede `true` verilir.
 */
export function useSuccessHold<T = true>(ms = SUCCESS_HOLD_MS): [T | null, (key: T) => void] {
  const [held, setHeld] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const celebrate = useCallback(
    (key: T) => {
      setHeld(() => key);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setHeld(null), ms);
    },
    [ms],
  );
  return [held, celebrate];
}

/** Butonun yerini alan onay: tam genişlikten daireye daralır, rengi yeşile döner, onay işareti zıplar. */
function DoneMark({ label }: { label: string }) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [shrink] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(label);
  }, [label]);

  useEffect(() => {
    if (width === 0) return;
    if (reduce) {
      shrink.setValue(1);
      pop.setValue(1);
      return;
    }
    // Genişlik ve renk yerel sürücüde canlandırılamaz (JS); onay işareti yerel sürücüde zıplar.
    Animated.timing(shrink, { toValue: 1, duration: 320, useNativeDriver: false }).start();
    Animated.spring(pop, { toValue: 1, delay: 220, speed: 14, bounciness: 14, useNativeDriver: true }).start();
  }, [width, reduce, shrink, pop]);

  const size = styles.primary.height;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={styles.doneWrap}
      onLayout={(event) => width === 0 && setWidth(event.nativeEvent.layout.width)}>
      <Animated.View
        style={[
          styles.done,
          width > 0 && {
            width: shrink.interpolate({ inputRange: [0, 1], outputRange: [width, size] }),
            backgroundColor: shrink.interpolate({ inputRange: [0, 1], outputRange: [colors.accent, colors.success] }),
          },
        ]}>
        <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <CheckIcon size={26} color={colors.surface} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export function ErrorNote({ children, locked = false }: { children: ReactNode; locked?: boolean }) {
  const Icon = locked ? LockIcon : AlertIcon;
  return (
    <View accessibilityRole="alert" style={styles.errorNote}>
      <Icon size={18} color={colors.dangerText} />
      <Text style={styles.errorText}>{children}</Text>
    </View>
  );
}

/** Etiketli tek satırlık metin kutusu (tasarımdaki 52 px yükseklik). */
export function TextField({ label, error, hint, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View>
      <Text style={textStyles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.disabledStrong}
        {...input}
        style={[styles.field, error ? styles.fieldError : null, input.style]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={textStyles.error}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={textStyles.help}>{hint}</Text>
      ) : null}
    </View>
  );
}

type SecondaryButtonProps = { label: string; onPress: () => void; icon?: ReactNode; disabled?: boolean; loading?: boolean };

/** Kart içi ikincil düğme (Fotoğraf çek, Dosya seç, Yükle). */
export function SecondaryButton({ label, onPress, icon, disabled = false, loading = false }: SecondaryButtonProps) {
  const inactive = disabled || loading;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.secondary, inactive && styles.secondaryDisabled]}>
      {loading ? <ActivityIndicator color={colors.text} /> : icon}
      <Text style={[styles.secondaryText, inactive && styles.primaryTextDisabled]}>{label}</Text>
    </Tappable>
  );
}

/** Küçük durum etiketi (Yüklendi, Zorunlu, İnceleniyor …). */
export function Pill({ label, color, background }: { label: string; color: string; background: string }) {
  return <Text style={[styles.pill, { color, backgroundColor: background }]}>{label}</Text>;
}

export const textStyles = StyleSheet.create({
  title: { marginTop: 28, fontSize: 36, fontWeight: '800', letterSpacing: -1, lineHeight: 40, color: colors.text },
  lead: { marginTop: 8, fontSize: 16, lineHeight: 23, color: colors.textMuted },
  label: { marginTop: 28, fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  help: { marginTop: 8, fontSize: 14, color: colors.textMuted },
  error: { marginTop: 8, fontSize: 14, color: colors.dangerText },
  link: { color: colors.link, fontWeight: '600' },
  strong: { color: colors.text, fontWeight: '600' },
  footnote: { marginTop: 14, fontSize: 13, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
});

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  screen: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 },
  progress: { flex: 1, flexDirection: 'row', gap: 4 },
  progressSegment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  progressSegmentDone: { backgroundColor: colors.accent },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  primary: {
    height: 56,
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: { backgroundColor: colors.border },
  doneWrap: { height: 56, alignItems: 'center', justifyContent: 'center' },
  done: { width: '100%', height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '800', color: colors.accentText },
  primaryTextDisabled: { color: colors.disabled },
  errorNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  errorText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.dangerText },
  field: {
    marginTop: 8,
    height: 52,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 17,
    paddingHorizontal: 14,
  },
  fieldError: { borderColor: colors.danger },
  secondary: {
    flex: 1,
    height: 44,
    // Web'de flex: 1, "flex-basis: 0%" olur ve sütun içinde height'ı yok sayar; düğme yazı yüksekliğine (19 px) iner.
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryDisabled: { opacity: 0.5 },
  secondaryText: { fontSize: 14, fontWeight: '600', color: colors.text },
  pill: { fontSize: 12, fontWeight: '600', borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
});
