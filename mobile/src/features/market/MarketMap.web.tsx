import { StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/ui/theme';

import type { MarketListing } from './api';
import { MarketCard } from './MarketCard';
import type { Place } from './searchModel';

type Props = { items: MarketListing[]; origin: Place; radiusKm: number; onOpen: (listing: MarketListing) => void };

/** Web'de react-native-maps çalışmaz; harita telefonda açılır, burada ilk ilan gösterilir. */
export function MarketMap({ items, onOpen }: Props) {
  const first = items[0];
  return (
    <View style={styles.root}>
      <View style={styles.note}>
        <Text style={styles.text}>Harita görünümü telefonda açılır; web üzerinde liste görünümünü kullan.</Text>
      </View>
      {first ? <MarketCard listing={first} onPress={() => onOpen(first)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  note: { padding: 20, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  text: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
