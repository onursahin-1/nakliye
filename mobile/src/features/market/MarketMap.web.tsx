import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { night } from '@/ui/theme';

import type { MarketListing } from './api';
import { MapCard } from './MapCard';
import type { Place } from './searchModel';

type Props = { items: MarketListing[]; origin: Place; radiusKm: number; now: Date; onOpen: (listing: MarketListing) => void; bottomInset: number };

/** Web'de react-native-maps çalışmaz; harita telefonda açılır, burada ilk ilan gösterilir. */
export function MarketMap({ items, now, onOpen, bottomInset }: Props) {
  const first = items[0];
  return (
    <View style={[styles.root, { paddingBottom: bottomInset }]}>
      <Text style={styles.text}>Harita görünümü telefonda açılır; web üzerinde liste görünümünü kullan.</Text>
      {first ? <MapCard listing={first} position={`1 / ${items.length}`} now={now} onPress={() => onOpen(first)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', gap: 16, paddingHorizontal: 16 },
  text: { fontSize: 14, lineHeight: 20, color: night.textMuted, textAlign: 'center' },
});
