import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import type { Province } from '@/features/listings/api';
import { PlaceSheet } from '@/features/listings/PlaceSheet';
import { PrimaryButton } from '@/ui/components';
import { CloseIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import {
  DESTINATION_RADII,
  destinationRadiusLabel,
  placeOf,
  RADII,
  RANGES,
  type MarketSearch,
  type Place,
} from './searchModel';
import { Tappable } from '@/ui/Tappable';

type Props = {
  visible: boolean;
  search: MarketSearch;
  /** Telefonun konumu (alınabildiyse). */
  gps: Place | null;
  provinces: Province[];
  onApply: (search: MarketSearch) => void;
  onClose: () => void;
};

/** Arama ayarları: başlangıç, yarıçap, isteğe bağlı varış, yükleme tarihi (tasarım: pano 33). */
export function SearchSheet({ visible, search, gps, provinces, onApply, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <SheetBody search={search} gps={gps} provinces={provinces} onApply={onApply} onClose={onClose} /> : null}
    </Modal>
  );
}

function SheetBody({ search, gps, provinces, onApply, onClose }: Omit<Props, 'visible'>) {
  const [draft, setDraft] = useState(search);
  const [picking, setPicking] = useState<'origin' | 'destination' | null>(null);
  const set = (patch: Partial<MarketSearch>) => setDraft((d) => ({ ...d, ...patch }));
  const usingGps = draft.origin === null || draft.origin.source === 'gps';

  return (
    <View style={styles.backdrop}>
      <Tappable feedback="none" accessibilityLabel="Pencereyi kapat" onPress={onClose} style={styles.flex} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            Arama ayarları
          </Text>
          <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} hitSlop={10} style={styles.close}>
            <CloseIcon size={22} color={colors.text} />
          </Tappable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Section title="BAŞLANGIÇ">
            <View style={styles.row}>
              <Choice
                title="Konumum"
                sub={gps ? gps.label : 'Konum izni yok'}
                on={usingGps && !!gps}
                disabled={!gps}
                onPress={() => set({ origin: null })}
              />
              <Choice title="İl / ilçe seç" sub={!usingGps && draft.origin ? draft.origin.label : 'Arama kutusundan'} on={!usingGps} onPress={() => setPicking('origin')} />
            </View>
            <Chips label="Başlangıç yarıçapı" options={RADII.map((r) => ({ value: r, label: `${r} km` }))} value={draft.radiusKm} onPick={(radiusKm) => set({ radiusKm })} />
          </Section>

          <Section title="VARIŞ" right="İsteğe bağlı">
            <Destination place={draft.destination} onPick={() => setPicking('destination')} onClear={() => set({ destination: null })} />
            {draft.destination ? (
              <Chips
                label="Varış yarıçapı"
                options={DESTINATION_RADII.map((r) => ({ value: r, label: destinationRadiusLabel(r) }))}
                value={draft.destinationRadius}
                onPick={(destinationRadius) => set({ destinationRadius })}
              />
            ) : null}
          </Section>

          <Section title="YÜKLEME TARİHİ">
            <Chips label="Yükleme tarihi" options={RANGES.map((r) => ({ value: r.value, label: r.label }))} value={draft.range} onPick={(range) => set({ range })} />
          </Section>
        </ScrollView>
        <View style={styles.footer}>
          <PrimaryButton label="İlanları göster" disabled={!draft.origin && !gps} onPress={() => onApply(draft)} />
        </View>
      </SafeAreaView>

      <PlaceSheet
        visible={picking !== null}
        title={picking === 'destination' ? 'Varış' : 'Başlangıç'}
        provinces={provinces}
        selectedId={null}
        onClose={() => setPicking(null)}
        onSelect={(district) => {
          set(picking === 'destination' ? { destination: placeOf(district, 'place') } : { origin: placeOf(district, 'place') });
          setPicking(null);
        }}
      />
    </View>
  );
}

function Section({ title, right, children }: { title: string; right?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {right ? <Text style={styles.muted}>{right}</Text> : null}
      </View>
      {children}
    </View>
  );
}

type ChoiceProps = { title: string; sub: string; on: boolean; disabled?: boolean; onPress: () => void };

function Choice({ title, sub, on, disabled = false, onPress }: ChoiceProps) {
  return (
    <Tappable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, on && styles.on, disabled && styles.off]}>
      <Text style={styles.choiceTitle}>{title}</Text>
      <Text style={styles.muted} numberOfLines={1}>
        {sub}
      </Text>
    </Tappable>
  );
}

function Destination({ place, onPick, onClear }: { place: Place | null; onPick: () => void; onClear: () => void }) {
  return (
    <View style={styles.destination}>
      <Tappable accessibilityRole="button" accessibilityLabel={`Varış: ${place?.label ?? 'Seçilmedi'}`} onPress={onPick} style={styles.flex}>
        <Text style={[styles.destinationText, !place && styles.placeholder]}>{place?.label ?? 'Varış seç (il ya da ilçe)'}</Text>
      </Tappable>
      {place ? (
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Varışı kaldır" onPress={onClear} hitSlop={8} style={styles.clear}>
          <CloseIcon size={14} color={colors.text} />
        </Tappable>
      ) : null}
    </View>
  );
}

type ChipsProps<T> = { label: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void };

function Chips<T>({ label, options, value, onPick }: ChipsProps<T>) {
  return (
    <View accessibilityLabel={label} style={styles.chips}>
      {options.map((o) => (
        <Tappable
          key={o.label}
          accessibilityRole="radio"
          accessibilityLabel={`${label}: ${o.label}`}
          accessibilityState={{ checked: o.value === value }}
          onPress={() => onPick(o.value)}
          style={[styles.chip, o.value === value && styles.on]}>
          <Text style={[styles.chipText, o.value === value && styles.onText]}>{o.label}</Text>
        </Tappable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    maxHeight: '88%',
    paddingTop: 8,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6 },
  title: { flex: 1, fontSize: 19, fontWeight: '700', color: colors.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 18 },
  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textSecondary },
  muted: { fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  choiceTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  on: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  onText: { color: colors.link },
  off: { opacity: 0.5 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: {
    flex: 1,
    height: 44,
    borderRadius: radius.md - 2,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  destination: {
    minHeight: 52,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  destinationText: { fontSize: 16, fontWeight: '600', color: colors.text },
  placeholder: { color: colors.disabled, fontWeight: '500' },
  clear: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
});
