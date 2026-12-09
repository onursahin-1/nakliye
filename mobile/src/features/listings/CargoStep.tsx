import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import type { TrailerType } from '@/features/preferences/api';
import { ADR, CARGO, trailerLabel } from '@/features/preferences/texts';
import { colors, radius } from '@/ui/theme';

import { SectionTitle } from './ListingUi';
import { cargoLabel, cleanNumber, MAX_WEIGHT, pickCargo, trailersFor, weightProblem, type ListingDraft } from './listingModel';
import { Tappable } from '@/ui/Tappable';

type Props = { draft: ListingDraft; onChange: (update: (draft: ListingDraft) => ListingDraft) => void };

const TRAILER_HINT: Record<TrailerType, string> = {
  curtainsider: 'Yandan ve üstten yüklenir',
  boxTrailer: 'Arkadan yüklenir, kilitlenir',
  reefer: 'Isı kontrollü kasa',
  tanker: 'Sıvı dökme yük',
  flatbed: 'Üstü açık, vinçle yüklenebilir',
  lowbed: 'Ağır ve yüksek yükler için alçak dorse',
};

/** Adım 3: yük türü, ağırlık, palet, uygun dorse, ADR (tasarım: pano 26). */
export function CargoStep({ draft, onChange }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.section}>
        <SectionTitle>YÜK TÜRÜ</SectionTitle>
        <View style={styles.grid}>
          {CARGO.map((c) => {
            const on = draft.cargo === c.type;
            return (
              <Tappable
                key={c.type}
                accessibilityRole="radio"
                accessibilityLabel={c.label}
                accessibilityState={{ checked: on }}
                onPress={() => onChange((d) => pickCargo(d, c.type))}
                style={[styles.tile, on && styles.tileOn]}>
                <Text style={[styles.tileTitle, on && styles.textOn]}>{c.label}</Text>
                <Text style={styles.tileHint}>{c.hint}</Text>
              </Tappable>
            );
          })}
        </View>
      </View>

      <Amounts draft={draft} onChange={onChange} />
      <TrailerList draft={draft} onChange={onChange} />
      <Adr draft={draft} onChange={onChange} />
    </View>
  );
}

function Amounts({ draft, onChange }: Props) {
  const weightError = weightProblem(draft.weight);
  return (
    <View style={styles.amounts}>
      <UnitField
        label="Ağırlık"
        a11y="Ağırlık (ton)"
        unit="ton"
        value={draft.weight}
        hint={weightError ?? `En fazla ${MAX_WEIGHT} ton`}
        error={!!weightError}
        onChange={(weight) => onChange((d) => ({ ...d, weight: cleanNumber(weight) }))}
      />
      <UnitField
        label="Palet sayısı"
        a11y="Palet sayısı"
        unit="palet"
        value={draft.pallets}
        hint="İsteğe bağlı"
        onChange={(pallets) => onChange((d) => ({ ...d, pallets: pallets.replace(/\D/g, '') }))}
      />
    </View>
  );
}

type UnitProps = { label: string; a11y: string; unit: string; value: string; hint: string; error?: boolean; onChange: (text: string) => void };

function UnitField({ label, a11y, unit, value, hint, error = false, onChange }: UnitProps) {
  return (
    <View style={styles.unitField}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.unitBox, error && styles.unitBoxError]}>
        <TextInput
          accessibilityLabel={a11y}
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          maxLength={6}
          placeholder="—"
          placeholderTextColor={colors.disabledStrong}
          style={styles.unitInput}
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
      <Text accessibilityRole={error ? 'alert' : undefined} style={[styles.unitHint, error && styles.errorText]}>
        {hint}
      </Text>
    </View>
  );
}

function TrailerList({ draft, onChange }: Props) {
  const allowed = trailersFor(draft.cargo);
  const name = draft.cargo ? cargoLabel(draft.cargo) : '';
  const hint = !draft.cargo ? 'Önce yük türünü seç.' : allowed.length === 1 ? `${name} yalnızca bu dorseyle taşınır.` : `${name} için uygun dorseler`;
  return (
    <View style={styles.section}>
      <SectionTitle>DORSE</SectionTitle>
      <Text style={styles.muted}>{hint}</Text>
      {allowed.length ? (
        <View style={styles.list}>
          {allowed.map((t, i) => {
            const on = draft.trailer === t;
            return (
              <Tappable
                key={t}
                accessibilityRole="radio"
                accessibilityLabel={trailerLabel(t)}
                accessibilityState={{ checked: on }}
                onPress={() => onChange((d) => ({ ...d, trailer: t }))}
                style={[styles.option, i > 0 && styles.optionDivider, on && styles.optionOn]}>
                <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                <View style={styles.flex}>
                  <Text style={styles.optionTitle}>{trailerLabel(t)}</Text>
                  <Text style={styles.muted}>{TRAILER_HINT[t]}</Text>
                </View>
              </Tappable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function Adr({ draft, onChange }: Props) {
  return (
    <View style={styles.adrCard}>
      <Tappable
        accessibilityRole="switch"
        accessibilityLabel="Tehlikeli madde (ADR)"
        accessibilityState={{ checked: draft.adr }}
        onPress={() => onChange((d) => ({ ...d, adr: !d.adr, adrClass: d.adr ? null : d.adrClass }))}
        style={styles.switchRow}>
        <View style={styles.flex}>
          <Text style={styles.optionTitle}>Tehlikeli madde (ADR)</Text>
          <Text style={styles.muted}>Yalnızca geçerli ADR belgesi olan şoförler görür</Text>
        </View>
        <View style={[styles.track, draft.adr && styles.trackOn]}>
          <View style={[styles.thumb, draft.adr && styles.thumbOn]} />
        </View>
      </Tappable>
      {draft.adr ? (
        <View style={styles.adrGrid}>
          {ADR.map((a) => {
            const on = draft.adrClass === a.type;
            return (
              <Tappable
                key={a.type}
                accessibilityRole="radio"
                accessibilityLabel={`ADR sınıf ${a.number} ${a.label}`}
                accessibilityState={{ checked: on }}
                onPress={() => onChange((d) => ({ ...d, adrClass: a.type }))}
                style={[styles.adrCell, on && styles.tileOn]}>
                <Text style={[styles.adrText, on && styles.textOn]} numberOfLines={1}>
                  <Text style={styles.adrNum}>{a.number}</Text> {a.label}
                </Text>
              </Tappable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { marginTop: 20, gap: 22 },
  section: { gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 68,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  tileTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  textOn: { color: colors.link },
  tileHint: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  amounts: { flexDirection: 'row', gap: 10 },
  unitField: { flex: 1, gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  unitBox: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 6,
  },
  unitBoxError: { borderColor: colors.danger },
  unitInput: { flex: 1, minWidth: 0, color: colors.text, fontSize: 18, fontWeight: '600' },
  unit: { fontSize: 15, color: colors.textMuted },
  unitHint: { fontSize: 12, color: colors.textMuted },
  errorText: { color: colors.dangerText },
  muted: { fontSize: 13, color: colors.textMuted },
  list: { marginTop: 2, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  option: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  optionDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  optionOn: { backgroundColor: colors.accentSoft },
  optionTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.disabled, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  adrCard: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  switchRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { width: 50, height: 30, borderRadius: 15, backgroundColor: colors.inputBorder, padding: 3 },
  trackOn: { backgroundColor: colors.accent },
  thumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.text },
  thumbOn: { marginLeft: 20 },
  adrGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 12 },
  adrCell: {
    width: '31%',
    flexGrow: 1,
    minHeight: 44,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md - 2,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  adrText: { fontSize: 13, color: colors.text },
  adrNum: { fontWeight: '700' },
});
