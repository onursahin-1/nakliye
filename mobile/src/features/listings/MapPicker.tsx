import { useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import MapView, { type Region as MapRegion } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { BackButton, PrimaryButton, SecondaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { District, Pin } from './api';
import { centerOf } from './listingModel';
import { checkPin } from './mapPickerModel';

type Props = {
  visible: boolean;
  title: string;
  district: District;
  pin: Pin | null;
  onSave: (pin: Pin | null) => void;
  onClose: () => void;
};

const DELTA = 0.06;

/** UC-02: konumu haritada düzelt. Harita kaydırılır, iğne ortada kalır (tasarım: pano 19). */
export function MapPicker({ visible, title, district, pin, onSave, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <MapBody title={title} district={district} pin={pin} onSave={onSave} onClose={onClose} /> : null}
    </Modal>
  );
}

function MapBody({ title, district, pin, onSave, onClose }: Omit<Props, 'visible'>) {
  const map = useRef<MapView>(null);
  const start = pin ?? centerOf(district);
  const [point, setPoint] = useState<Pin>(start);
  const check = checkPin(district, point);

  const backToCenter = () => {
    const center = centerOf(district);
    setPoint(center);
    map.current?.animateToRegion({ ...center, latitudeDelta: DELTA, longitudeDelta: DELTA }, 300);
  };

  return (
    <View style={styles.root}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...start, latitudeDelta: DELTA, longitudeDelta: DELTA }}
        onRegionChangeComplete={(region: MapRegion) => setPoint({ latitude: region.latitude, longitude: region.longitude })}
        toolbarEnabled={false}
      />
      <View pointerEvents="none" style={styles.pinWrap}>
        <View style={styles.pinHead} />
        <View style={styles.pinTail} />
      </View>
      <SafeAreaView edges={['top']} style={styles.header}>
        <BackButton label="Haritayı kapat" onPress={onClose} />
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </SafeAreaView>
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>İğneyi tam noktaya taşı</Text>
        <Text style={styles.sheetText}>Haritayı kaydır; iğne ortada kalır. Şoför bu noktaya gelir.</Text>
        <Text accessibilityRole={check.far ? 'alert' : undefined} style={[styles.note, check.far && styles.noteFar]}>
          {check.note}
        </Text>
        <View style={styles.row}>
          <SecondaryButton label="İlçe merkezine dön" onPress={backToCenter} />
        </View>
        <PrimaryButton label="Konumu kaydet" disabled={check.far} onPress={() => onSave(check.pinToSave)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  pinWrap: { position: 'absolute', top: '50%', left: '50%', marginLeft: -14, marginTop: -40, alignItems: 'center' },
  pinHead: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.accentText },
  pinTail: { width: 4, height: 14, backgroundColor: colors.accentText },
  header: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  title: {
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
    paddingBottom: 32,
    gap: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surfaceRaised,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  sheetText: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  note: {
    padding: 10,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    color: colors.textSecondary,
    fontSize: 14,
  },
  noteFar: { backgroundColor: colors.dangerSoft, color: colors.dangerText },
  row: { flexDirection: 'row' },
});
