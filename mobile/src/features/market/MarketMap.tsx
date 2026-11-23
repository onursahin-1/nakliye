import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { money } from '@/features/listings/format';
import { colors, radius } from '@/ui/theme';

import type { MarketListing } from './api';
import { MarketCard } from './MarketCard';
import type { Place } from './searchModel';

type Props = { items: MarketListing[]; origin: Place; radiusKm: number; onOpen: (listing: MarketListing) => void };

/** Harita görünümü: ilanlar tutar yazan iğneler, başlangıcın çevresinde yarıçap çemberi (tasarım: pano 32). */
export function MarketMap({ items, origin, radiusKm, onOpen }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const delta = (radiusKm * 2.6) / 111;

  return (
    <View style={styles.root}>
      <View style={styles.map}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={{ latitude: origin.latitude, longitude: origin.longitude, latitudeDelta: delta, longitudeDelta: delta }}
          toolbarEnabled={false}>
          <Circle
            center={{ latitude: origin.latitude, longitude: origin.longitude }}
            radius={radiusKm * 1000}
            strokeColor={colors.accent}
            strokeWidth={1.5}
            fillColor="rgba(245,165,36,0.06)"
          />
          {items.map((item) => (
            <Marker
              key={item.id}
              testID={`pin-${item.id}`}
              coordinate={{ latitude: item.pickup.latitude, longitude: item.pickup.longitude }}
              onPress={() => setSelectedId(item.id)}>
              <View style={[styles.pin, item.id === selected?.id && styles.pinOn]}>
                <Text style={[styles.pinText, item.id === selected?.id && styles.pinTextOn]}>{money(item.driverPayout)}</Text>
              </View>
            </Marker>
          ))}
        </MapView>
      </View>
      {selected ? <MarketCard listing={selected} onPress={() => onOpen(selected)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  map: { height: 420, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#14171C' },
  pin: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 2, borderColor: '#0D0F12', backgroundColor: colors.text },
  pinOn: { backgroundColor: colors.accent },
  pinText: { fontSize: 13, fontWeight: '700', color: '#121418' },
  pinTextOn: { color: colors.accentText },
});
