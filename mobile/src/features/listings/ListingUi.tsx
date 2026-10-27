import { useState, type ReactNode } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CheckIcon, CloseIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

/** İlan formunun küçük yapı taşları: seçim kutusu, seçenek listesi, çip, bölüm başlığı, kart. */

export function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{children}</Text>
      {right ? <Text style={styles.sectionRight}>{right}</Text> : null}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

type ChipProps = { label: string; on: boolean; onPress: () => void; disabled?: boolean; role?: 'radio' | 'checkbox' };

export function Chip({ label, on, onPress, disabled = false, role = 'radio' }: ChipProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn, disabled && styles.off]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

type SelectProps = { label: string; value: string | null; placeholder: string; onPress: () => void; error?: boolean };

/** Dokununca seçenek listesi açılan kutu. */
export function SelectField({ label, value, placeholder, onPress, error = false }: SelectProps) {
  return (
    <View style={styles.flex}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        onPress={onPress}
        style={[styles.select, error && styles.selectError]}>
        <Text style={[styles.selectText, !value && styles.placeholder]} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
        <Text style={styles.caret}>▾</Text>
      </Pressable>
    </View>
  );
}

export type Option<T> = { value: T; label: string };

type SheetProps<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  onClose: () => void;
  searchable?: boolean;
};

/** Türkçe büyük/küçük harf ve şapka farkını gözetmeden arar ("istanbul" → "İstanbul"). */
export function normalizeSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u')
    .trim();
}

export function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose, searchable = false }: SheetProps<T>) {
  const [query, setQuery] = useState('');
  const needle = normalizeSearch(query);
  const shown = needle ? options.filter((o) => normalizeSearch(o.label).includes(needle)) : options;
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={close} hitSlop={10} style={styles.close}>
            <CloseIcon size={22} color={colors.text} />
          </Pressable>
        </View>
        {searchable ? (
          <TextInput
            accessibilityLabel={`${title} ara`}
            value={query}
            onChangeText={setQuery}
            placeholder="Ara"
            placeholderTextColor={colors.disabledStrong}
            autoCorrect={false}
            style={styles.search}
          />
        ) : null}
        <FlatList
          data={shown}
          keyExtractor={(item) => String(item.value)}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: item.value === selected }}
              onPress={() => {
                setQuery('');
                onSelect(item.value);
              }}
              style={styles.option}>
              <Text style={[styles.optionText, item.value === selected && styles.optionOn]}>{item.label}</Text>
              {item.value === selected ? <CheckIcon size={18} color={colors.accent} /> : null}
            </Pressable>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Sonuç yok.</Text>}
        />
      </SafeAreaView>
    </Modal>
  );
}

export const listingStyles = StyleSheet.create({
  stepTitle: { marginTop: 4, fontSize: 32, fontWeight: '700', lineHeight: 36, color: colors.text },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionRow: { marginTop: 24, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  sectionRight: { fontSize: 13, color: colors.textMuted },
  card: {
    padding: 14,
    gap: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.link },
  off: { opacity: 0.4 },
  fieldLabel: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  select: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  selectError: { borderColor: colors.danger },
  selectText: { flex: 1, fontSize: 16, color: colors.text },
  placeholder: { color: colors.disabledStrong },
  caret: { fontSize: 14, color: colors.textMuted },
  sheet: { flex: 1, backgroundColor: colors.background },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  sheetTitle: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: {
    marginHorizontal: 20,
    marginBottom: 8,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
  },
  option: {
    minHeight: 52,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  optionText: { fontSize: 17, color: colors.text },
  optionOn: { color: colors.link, fontWeight: '600' },
  empty: { padding: 20, color: colors.textMuted, fontSize: 15 },
});
