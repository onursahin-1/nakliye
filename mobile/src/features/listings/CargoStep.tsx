import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ADR, CARGO, TRAILERS } from '@/features/preferences/texts';
import { colors, radius } from '@/ui/theme';

import { Card, Chip, SectionLabel } from './ListingUi';
import { cleanNumber, pickCargo, trailersFor, weightProblem, type ListingDraft } from './listingModel';

type Props = { draft: ListingDraft; onChange: (update: (draft: ListingDraft) => ListingDraft) => void };

/** Adım 2: yük türü, ağırlık, palet, gereken dorse, ADR (pano 20). */
export function CargoStep({ draft, onChange }: Props) {
  const allowed = trailersFor(draft.cargo);
  const weightError = weightProblem(draft.weight);

  return (
    <View>
      <SectionLabel>YÜK TÜRÜ</SectionLabel>
      <View style={styles.chips}>
        {CARGO.map((c) => (
          <Chip key={c.type} label={c.label} on={draft.cargo === c.type} onPress={() => onChange((d) => pickCargo(d, c.type))} />
        ))}
      </View>

      <View style={styles.row}>
        <NumberField label="Ağırlık (ton)" value={draft.weight} error={!!weightError} onChange={(weight) => onChange((d) => ({ ...d, weight }))} />
        <NumberField label="Palet sayısı (isteğe bağlı)" value={draft.pallets} onChange={(pallets) => onChange((d) => ({ ...d, pallets: pallets.replace(/\D/g, '') }))} />
      </View>
      {weightError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {weightError}
        </Text>
      ) : null}

      <SectionLabel>GEREKEN DORSE</SectionLabel>
      <Text style={styles.hint}>{draft.cargo ? 'Yalnızca bu yükü taşıyabilen dorseler seçilebilir.' : 'Önce yük türünü seç.'}</Text>
      <View style={styles.chips}>
        {TRAILERS.map((t) => (
          <Chip
            key={t.type}
            label={t.label}
            on={draft.trailer === t.type && allowed.includes(t.type)}
            disabled={!allowed.includes(t.type)}
            onPress={() => onChange((d) => ({ ...d, trailer: t.type }))}
          />
        ))}
      </View>

      <View style={styles.adr}>
        <Card>
          <AdrSwitch on={draft.adr} onPress={() => onChange((d) => ({ ...d, adr: !d.adr, adrClass: d.adr ? null : d.adrClass }))} />
          {draft.adr ? (
            <View style={styles.grid}>
              {ADR.map((a) => (
                <Pressable
                  key={a.type}
                  accessibilityRole="radio"
                  accessibilityLabel={`ADR sınıf ${a.number} ${a.label}`}
                  accessibilityState={{ checked: draft.adrClass === a.type }}
                  onPress={() => onChange((d) => ({ ...d, adrClass: a.type }))}
                  style={[styles.adrCell, draft.adrClass === a.type && styles.adrOn]}>
                  <Text style={styles.adrNum}>Sınıf {a.number}</Text>
                  <Text style={styles.adrLabel}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Card>
      </View>
    </View>
  );
}

function NumberField({ label, value, onChange, error = false }: { label: string; value: string; onChange: (text: string) => void; error?: boolean }) {
  return (
    <View style={styles.flex}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => onChange(cleanNumber(text))}
        keyboardType="decimal-pad"
        maxLength={6}
        style={[styles.input, error && styles.inputError]}
      />
    </View>
  );
}

function AdrSwitch({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Tehlikeli madde (ADR)" accessibilityState={{ checked: on }} onPress={onPress} style={styles.switchRow}>
      <View style={styles.flex}>
        <Text style={styles.switchTitle}>Tehlikeli madde (ADR)</Text>
        <Text style={styles.hint}>Yalnızca geçerli ADR belgesi olan şoförler görür</Text>
      </View>
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.thumb, on && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { marginTop: 18, flexDirection: 'row', gap: 10 },
  fieldLabel: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  input: {
    height: 52,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 17,
    paddingHorizontal: 14,
  },
  inputError: { borderColor: colors.danger },
  error: { marginTop: 8, fontSize: 14, color: colors.dangerText },
  hint: { marginBottom: 10, fontSize: 13, color: colors.textMuted },
  adr: { marginTop: 24 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  switchTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  track: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.border, padding: 3 },
  trackOn: { backgroundColor: colors.accent },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.textSecondary },
  thumbOn: { marginLeft: 18, backgroundColor: colors.accentText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  adrCell: {
    width: '31%',
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  adrOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  adrNum: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  adrLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
});
