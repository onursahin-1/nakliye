import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from './theme';

/** Kaydırılan içerik saat ve pil göstergelerinin altına girmesin diye durum çubuğunun arkasına konan şerit. */
export function StatusShade({ color = colors.background }: { color?: string }) {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.shade, { height: insets.top, backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
});
