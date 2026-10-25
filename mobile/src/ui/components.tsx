import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlertIcon, ChevronLeftIcon, LockIcon } from './icons';
import { colors, radius } from './theme';

/**
 * Kayıt akışı ekranlarının ortak iskeleti.
 * - Klavye açılınca içerik yukarı kayar; alttaki ana düğme klavyenin arkasında kalmaz.
 * - Boş bir yere dokunmak veya ekranı aşağı sürüklemek klavyeyi kapatır
 *   (iOS'un sayı klavyesinde "Bitti" tuşu olmadığı için gerekli).
 * - Küçük ekranlarda içerik kaydırılabilir.
 */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          testID="screen-scroll"
          style={styles.flex}
          contentContainerStyle={styles.screen}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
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
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.back} hitSlop={8}>
      <ChevronLeftIcon size={20} color={colors.text} />
    </Pressable>
  );
}

type PrimaryButtonProps = { label: string; onPress: () => void; disabled?: boolean; loading?: boolean };

export function PrimaryButton({ label, onPress, disabled = false, loading = false }: PrimaryButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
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
    </Pressable>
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

export const textStyles = StyleSheet.create({
  title: { marginTop: 28, fontSize: 34, fontWeight: '700', lineHeight: 38, color: colors.text },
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
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryDisabled: { backgroundColor: colors.border },
  primaryText: { fontSize: 17, fontWeight: '700', color: colors.accentText },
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
});
