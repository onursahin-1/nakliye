import { useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/ui/Text';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { District, Province } from './api';
import { normalizeSearch } from './ListingUi';
import { Tappable } from '@/ui/Tappable';

const LIMIT = 50;

/**
 * Tek kutuda il ve ilçe araması: ilçe adı yazınca il kendiliğinden gelir ("nil" → Nilüfer · Bursa),
 * il adı yazınca o ilin ilçeleri listelenir. Önce adı yazılanla başlayanlar, sonra içinde geçenler gelir.
 */
export function searchPlaces(provinces: Province[], query: string): District[] {
  const needle = normalizeSearch(query);
  if (!needle) return [];
  const ranked: { district: District; rank: number }[] = [];
  for (const province of provinces) {
    const provinceHit = normalizeSearch(province.name).startsWith(needle);
    for (const district of province.districts) {
      const name = normalizeSearch(district.name);
      const rank = name.startsWith(needle) ? 0 : provinceHit ? 1 : name.includes(needle) ? 2 : -1;
      if (rank >= 0) ranked.push({ district, rank });
    }
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || a.district.name.localeCompare(b.district.name, 'tr'))
    .slice(0, LIMIT)
    .map((r) => r.district);
}

type Row = { key: string; kind: 'province'; province: Province } | { key: string; kind: 'district'; district: District } | { key: string; kind: 'back' };

function rowsFor(provinces: Province[], query: string, browse: Province | null): Row[] {
  if (query.trim()) return searchPlaces(provinces, query).map((d) => ({ key: `d${d.id}`, kind: 'district', district: d }));
  if (browse) return [{ key: 'back', kind: 'back' }, ...browse.districts.map((d): Row => ({ key: `d${d.id}`, kind: 'district', district: d }))];
  return provinces.map((p) => ({ key: `p${p.code}`, kind: 'province', province: p }));
}

type Props = {
  visible: boolean;
  title: string;
  provinces: Province[];
  selectedId: number | null;
  onSelect: (district: District) => void;
  onClose: () => void;
};

export function PlaceSheet({ visible, title, provinces, selectedId, onSelect, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState<Province | null>(null);
  const reset = () => {
    setQuery('');
    setBrowse(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const rows = rowsFor(provinces, query, browse);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.sheet}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Kapat" onPress={close} hitSlop={10} style={styles.close}>
            <CloseIcon size={22} color={colors.text} />
          </Tappable>
        </View>
        <TextInput
          accessibilityLabel="İl ya da ilçe ara"
          value={query}
          onChangeText={setQuery}
          placeholder="İl ya da ilçe yaz"
          placeholderTextColor={colors.disabledStrong}
          autoCorrect={false}
          autoFocus
          style={styles.search}
        />
        <Text style={styles.hint}>İlçe adını yazman yeterli; il kendiliğinden seçilir.</Text>
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          renderItem={({ item }) => (
            <PlaceRow
              row={item}
              selectedId={selectedId}
              onBack={() => setBrowse(null)}
              onBrowse={setBrowse}
              onPick={(district) => {
                reset();
                onSelect(district);
              }}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>Bu adla bir il ya da ilçe bulunamadı.</Text>}
        />
      </SafeAreaView>
    </Modal>
  );
}

type RowProps = { row: Row; selectedId: number | null; onBack: () => void; onBrowse: (p: Province) => void; onPick: (d: District) => void };

function PlaceRow({ row, selectedId, onBack, onBrowse, onPick }: RowProps) {
  if (row.kind === 'back') {
    return (
      <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Tüm iller" onPress={onBack} style={styles.row}>
        <ChevronLeftIcon size={18} color={colors.link} />
        <Text style={styles.back}>Tüm iller</Text>
      </Tappable>
    );
  }
  if (row.kind === 'province') {
    const p = row.province;
    return (
      <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={`${p.name} ilçeleri`} onPress={() => onBrowse(p)} style={styles.row}>
        <Text style={styles.name}>{p.name}</Text>
        <Text style={styles.side}>{p.districts.length} ilçe</Text>
        <ChevronRightIcon size={16} color={colors.textMuted} />
      </Tappable>
    );
  }
  const d = row.district;
  const on = d.id === selectedId;
  return (
    <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={`${d.name}, ${d.provinceName}`} accessibilityState={{ selected: on }} onPress={() => onPick(d)} style={styles.row}>
      <Text style={[styles.name, on && styles.on]}>{d.name}</Text>
      <Text style={styles.side}>{d.provinceName}</Text>
      {on ? <CheckIcon size={18} color={colors.link} /> : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: {
    marginHorizontal: 20,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
  },
  hint: { marginHorizontal: 20, marginTop: 8, marginBottom: 6, fontSize: 13, color: colors.textMuted },
  row: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  name: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  on: { color: colors.link },
  side: { fontSize: 14, color: colors.textMuted },
  back: { fontSize: 15, fontWeight: '600', color: colors.link },
  empty: { padding: 20, color: colors.textMuted, fontSize: 15 },
});
