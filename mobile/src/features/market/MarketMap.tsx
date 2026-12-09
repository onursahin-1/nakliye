import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';

import { Text } from '@/ui/Text';
import { money } from '@/features/listings/format';
import { colors } from '@/ui/theme';

import type { MarketListing } from './api';
import { MapCard, MapPeek } from './MapCard';
import type { Place } from './searchModel';

type Props = {
  items: MarketListing[];
  origin: Place;
  radiusKm: number;
  now: Date;
  onOpen: (listing: MarketListing) => void;
  /** Kartların alt sekme çubuğunun üstünde durması için bırakılan boşluk. */
  bottomInset: number;
};

/**
 * Koyu tam ekran harita: ilanlar tutar yazan iğneler, seçili ilanın güzergahı sarı çizgi,
 * başlangıcın çevresinde yarıçap çemberi; altta seçili ilanın sarı kartı ve sıradakinin ucu (tasarım: harita görünümü).
 */
export function MarketMap({ items, origin, radiusKm, now, onOpen, bottomInset }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = Math.max(0, items.findIndex((i) => i.id === selectedId));
  const selected = items[index] ?? null;
  const next = items.length > 1 ? items[(index + 1) % items.length] : null;
  const delta = (radiusKm * 2.6) / 111;
  const map = useRef<MapView>(null);
  // Başlangıç ve bütün yükleme noktaları ekrana sığdırılır; kartların ve arama kutusunun altında kalmasınlar.
  const fit = () =>
    map.current?.fitToCoordinates?.(
      [{ latitude: origin.latitude, longitude: origin.longitude }, ...items.map((i) => ({ latitude: i.pickup.latitude, longitude: i.pickup.longitude }))],
      { edgePadding: { top: 120, right: 60, bottom: 120, left: 60 }, animated: false },
    );

  return (
    <View style={styles.root}>
      <MapView
        ref={map}
        onMapReady={fit}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: origin.latitude, longitude: origin.longitude, latitudeDelta: delta, longitudeDelta: delta }}
        customMapStyle={DARK_MAP}
        userInterfaceStyle="dark"
        mapPadding={{ top: 170, right: 0, bottom: bottomInset + 320, left: 0 }}
        toolbarEnabled={false}>
        <Circle
          center={{ latitude: origin.latitude, longitude: origin.longitude }}
          radius={radiusKm * 1000}
          strokeColor="rgba(240,177,59,0.6)"
          strokeWidth={1.5}
          fillColor="rgba(240,177,59,0.06)"
        />
        {selected ? (
          <Polyline
            coordinates={[
              { latitude: selected.pickup.latitude, longitude: selected.pickup.longitude },
              { latitude: selected.delivery.latitude, longitude: selected.delivery.longitude },
            ]}
            strokeColor={colors.accent}
            strokeWidth={5}
            geodesic
          />
        ) : null}
        {selected ? (
          <Marker coordinate={{ latitude: selected.delivery.latitude, longitude: selected.delivery.longitude }} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.end} />
          </Marker>
        ) : null}
        {items.map((item) => {
          const on = item.id === selected?.id;
          return (
            <Marker
              key={item.id}
              testID={`pin-${item.id}`}
              coordinate={{ latitude: item.pickup.latitude, longitude: item.pickup.longitude }}
              onPress={() => setSelectedId(item.id)}
              zIndex={on ? 2 : 1}>
              <View style={[styles.pin, on && styles.pinOn]}>
                <Text style={[styles.pinText, on && styles.pinTextOn]}>{money(item.driverPayout)}</Text>
              </View>
            </Marker>
          );
        })}
      </MapView>
      {selected ? (
        <View style={[styles.cards, { bottom: bottomInset }]}>
          <View style={styles.cardMain}>
            <MapCard listing={selected} position={`${index + 1} / ${items.length}`} now={now} onPress={() => onOpen(selected)} />
          </View>
          {next ? <MapPeek listing={next} onPress={() => setSelectedId(next.id)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Google haritası için koyu stil (Android). iOS'ta userInterfaceStyle="dark" kullanılır. */
const DARK_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#1d1f23' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8f9399' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1f23' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#3a3d44' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2e3136' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3b3e45' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#232a33' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5d6672' }] },
];

const styles = StyleSheet.create({
  root: { flex: 1 },
  pin: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: '#4A4D54', backgroundColor: '#2B2D32' },
  pinOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  pinText: { fontSize: 13, fontWeight: '800', color: colors.inkText },
  pinTextOn: { color: colors.accentText },
  end: { width: 14, height: 14, backgroundColor: colors.inkText, borderWidth: 2, borderColor: colors.ink },
  cards: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'stretch', gap: 12, paddingLeft: 16 },
  cardMain: { width: '82%' },
});
