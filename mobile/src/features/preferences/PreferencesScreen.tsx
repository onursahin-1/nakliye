import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { fromIsoDate } from '@/features/onboarding/dates';
import { useAuthStore } from '@/stores/authStore';
import { BackButton, ErrorNote, PrimaryButton, Screen, TextField, textStyles } from '@/ui/components';
import { CheckIcon, ClockIcon, LockIcon, TruckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';
import { withSuffix } from '@/ui/turkishSuffix';

import type { AdrDocumentState, PreferencesView } from './api';
import { allowedCargo, evaluateForm, formActions, fromView, normalizePlate, type PreferencesForm } from './preferencesModel';
import { ADR, CARGO, DISTANCE_PRESETS, DISTANCE_STEP, REGIONS, TRAILERS, distanceText, trailerLabel } from './texts';
import { usePreferences, useSavePreferences } from './usePreferences';
import { Tappable } from '@/ui/Tappable';

/** UC-01: şoförün aracı ve yük tercihleri (tasarım: Yük tercihlerim, pano 16). */
export function PreferencesScreen() {
  const preferences = usePreferences();

  if (preferences.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (preferences.isError) {
    return (
      <Screen>
        <ErrorNote>{preferences.error instanceof ApiError ? preferences.error.message : 'Tercihler yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }
  return <PreferencesFormView view={preferences.data} />;
}

type Update = (change: (form: PreferencesForm) => PreferencesForm) => void;

function PreferencesFormView({ view }: { view: PreferencesView }) {
  const router = useRouter();
  const pending = useAuthStore((state) => state.user?.status === 'pendingApproval');
  const [form, setForm] = useState(() => fromView(view));
  const [editingVehicle, setEditingVehicle] = useState(view.vehicle === null);
  const save = useSavePreferences();
  const { blockers, input } = evaluateForm(form, view);

  const update: Update = (change) => {
    save.reset();
    setForm(change);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton label="Geri dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <Text accessibilityRole="header" style={textStyles.title}>
        Yük tercihlerim
      </Text>
      <Text style={textStyles.lead}>
        Yük pazarında yalnızca aracına ve tercihlerine uyan ilanlar listelenir; işverenler de seni bu bilgilere göre bulur.
      </Text>
      {pending ? <PendingBanner /> : null}

      <VehicleSection view={view} form={form} editing={editingVehicle} setEditing={setEditingVehicle} update={update} />
      <CargoSection view={view} form={form} update={update} />
      <AdrSection state={view.adrDocument.state} validUntil={view.adrDocument.validUntil} form={form} update={update} />
      <DistanceSection form={form} update={update} />
      <RegionSection form={form} update={update} />

      <SaveArea
        saved={save.isSuccess}
        error={save.error}
        blockers={blockers}
        loading={save.isPending}
        onSave={() => {
          if (!input) return;
          save.mutate(input, {
            onSuccess: (saved) => {
              setForm(fromView(saved));
              setEditingVehicle(false);
            },
          });
        }}
      />
    </Screen>
  );
}

function PendingBanner() {
  return (
    <View testID="pending-banner" style={styles.banner}>
      <ClockIcon size={18} color={colors.link} />
      <Text style={styles.bannerText}>
        Belgelerin inceleniyor. Tercihlerini şimdiden kaydedebilirsin; hesabın onaylanınca ilanlar bunlara göre listelenir.
      </Text>
    </View>
  );
}

function SectionTitle({ children, right }: { children: string; right?: string }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>{children}</Text>
      {right ? <Text style={styles.sectionRight}>{right}</Text> : null}
    </View>
  );
}

type SectionProps = { form: PreferencesForm; update: Update };

type VehicleProps = SectionProps & { view: PreferencesView; editing: boolean; setEditing: (editing: boolean) => void };

function VehicleSection({ view, form, editing, setEditing, update }: VehicleProps) {
  return (
    <View>
      <SectionTitle>ARACIM</SectionTitle>
      <View style={styles.card}>
        {editing ? (
          <VehicleEditor view={view} form={form} update={update} onDone={() => setEditing(false)} />
        ) : (
          <View style={styles.vehicleRow}>
            <View style={styles.vehicleIcon}>
              <TruckIcon size={20} color={colors.link} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{form.trailer ? trailerLabel(form.trailer) : 'Araç eklenmedi'}</Text>
              <Text style={styles.cardMeta}>
                {normalizePlate(form.plate)} · {form.capacity} ton
              </Text>
            </View>
            <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Aracı düzenle" onPress={() => setEditing(true)} hitSlop={12}>
              <Text style={styles.link}>Düzenle</Text>
            </Tappable>
          </View>
        )}
      </View>
      {form.dropNote ? <Text style={styles.dropNote}>{form.dropNote}</Text> : null}
    </View>
  );
}

function VehicleEditor({ view, form, update, onDone }: SectionProps & { view: PreferencesView; onDone: () => void }) {
  const ready = form.trailer !== null && form.plate.trim().length > 0 && form.capacity.length > 0;
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.plate}>
          <TextField
            label="Plaka"
            value={form.plate}
            onChangeText={(text) => update((f) => formActions.setPlate(f, text.toUpperCase()))}
            autoCapitalize="characters"
            placeholder="16 MK 482"
            maxLength={12}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="Kapasite (t)"
            value={form.capacity}
            onChangeText={(text) => update((f) => formActions.setCapacity(f, text))}
            keyboardType="decimal-pad"
            placeholder="26"
            maxLength={5}
          />
        </View>
      </View>
      <Text style={[textStyles.label, styles.smallLabel]}>Dorse tipi</Text>
      <View style={styles.chips}>
        {TRAILERS.map((trailer) => (
          <Chip
            key={trailer.type}
            label={trailer.label}
            on={form.trailer === trailer.type}
            role="radio"
            onPress={() => update((f) => formActions.pickTrailer(f, trailer.type, allowedCargo(view, trailer.type)))}
          />
        ))}
      </View>
      {view.vehicle || ready ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={onDone} style={styles.done} hitSlop={6}>
          <Text style={styles.link}>Tamam</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

function CargoSection({ view, form, update }: SectionProps & { view: PreferencesView }) {
  const allowed = allowedCargo(view, form.trailer);
  return (
    <View>
      <SectionTitle>TAŞIDIĞIM YÜKLER</SectionTitle>
      <View style={styles.card}>
        {form.trailer === null ? <Text style={styles.cardMeta}>Önce dorse tipini seç.</Text> : null}
        {CARGO.map((cargo) => {
          const ok = allowed.includes(cargo.type);
          return (
            <SwitchRow
              key={cargo.type}
              label={cargo.label}
              hint={ok ? cargo.hint : `${cargo.hint} · aracınla taşınamaz`}
              on={ok && form.cargo.includes(cargo.type)}
              disabled={!ok}
              onPress={() => update((f) => formActions.toggleCargo(f, cargo.type))}
            />
          );
        })}
      </View>
    </View>
  );
}

const ADR_LOCKED: Record<Exclude<AdrDocumentState, 'valid'>, string> = {
  none: 'Tehlikeli madde taşımak için geçerli ADR belgesi gerekir.',
  pending: 'ADR belgen inceleniyor; onaylanınca sınıfları seçebilirsin.',
  rejected: 'ADR belgen reddedildi; yeniden yükleyip onay almalısın.',
  expired: 'ADR belgenin süresi doldu; yenisini yükle.',
};

type AdrProps = SectionProps & { state: AdrDocumentState; validUntil: string | null };

function AdrSection({ state, validUntil, form, update }: AdrProps) {
  const unlocked = state === 'valid';
  const router = useRouter();
  return (
    <View>
      <SectionTitle right={unlocked ? `${form.adr.length} / 9 sınıf` : undefined}>TEHLİKELİ MADDE (ADR)</SectionTitle>
      <View style={styles.card}>
        <View style={styles.grid}>
          {ADR.map((adr) => (
            <Tappable
              key={adr.type}
              accessibilityRole="checkbox"
              accessibilityLabel={`ADR sınıf ${adr.number} ${adr.label}`}
              accessibilityState={{ checked: unlocked && form.adr.includes(adr.type), disabled: !unlocked }}
              disabled={!unlocked}
              onPress={() => update((f) => formActions.toggleAdr(f, adr.type))}
              style={[styles.adr, unlocked && form.adr.includes(adr.type) && styles.chipOn, !unlocked && styles.off]}>
              <Text style={styles.adrNumber}>Sınıf {adr.number}</Text>
              <Text style={styles.adrLabel}>{adr.label}</Text>
            </Tappable>
          ))}
        </View>
        {unlocked ? (
          <View style={styles.inline}>
            <CheckIcon size={16} color={colors.success} />
            <Text style={styles.cardMeta}>
              ADR belgen onaylı{validUntil ? ` · ${withSuffix(fromIsoDate(validUntil), 'dative')} kadar geçerli` : ''}
            </Text>
          </View>
        ) : (
          <View>
            <View style={styles.inline}>
              <LockIcon size={16} color={colors.textMuted} />
              <Text style={[styles.cardMeta, styles.flex]}>{ADR_LOCKED[state]}</Text>
            </View>
            {state === 'pending' ? null : (
              <Tappable feedback="fade" accessibilityRole="button" onPress={() => router.push('/belgelerim')} style={styles.done} hitSlop={6}>
                <Text style={styles.link}>ADR belgesi yükle</Text>
              </Tappable>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function DistanceSection({ form, update }: SectionProps) {
  const step = (delta: number) => update((f) => formActions.setDistance(f, f.maxDistanceKm + delta));
  return (
    <View>
      <SectionTitle>TEK SEFERDE EN FAZLA</SectionTitle>
      <View style={styles.card}>
        <View style={styles.stepper}>
          <StepButton label="−" a11y={`${DISTANCE_STEP} km azalt`} onPress={() => step(-DISTANCE_STEP)} />
          <Text testID="distance-value" style={styles.distance}>
            {distanceText(form.maxDistanceKm)}
          </Text>
          <StepButton label="+" a11y={`${DISTANCE_STEP} km artır`} onPress={() => step(DISTANCE_STEP)} />
        </View>
        <View style={styles.chips}>
          {DISTANCE_PRESETS.map((km) => (
            <Chip
              key={km}
              label={distanceText(km)}
              on={form.maxDistanceKm === km}
              role="radio"
              onPress={() => update((f) => formActions.setDistance(f, km))}
            />
          ))}
        </View>
        <Text style={styles.cardMeta}>Yükleme ile teslim arası yol mesafesi bundan uzun olan ilanlar gösterilmez.</Text>
      </View>
    </View>
  );
}

function RegionSection({ form, update }: SectionProps) {
  return (
    <View>
      <SectionTitle>ÇALIŞTIĞIM BÖLGELER</SectionTitle>
      <View style={styles.chips}>
        {REGIONS.map((region) => (
          <Chip
            key={region.type}
            label={region.label}
            on={form.regions.includes(region.type)}
            role="checkbox"
            onPress={() => update((f) => formActions.toggleRegion(f, region.type))}
          />
        ))}
      </View>
      <Text style={[styles.cardMeta, styles.after]}>Yükleme noktası seçtiğin bölgelerde olan ilanlar gösterilir.</Text>
    </View>
  );
}

type SaveProps = { saved: boolean; error: Error | null; blockers: string[]; loading: boolean; onSave: () => void };

function SaveArea({ saved, error, blockers, loading, onSave }: SaveProps) {
  return (
    <View style={styles.save}>
      {saved ? (
        <View testID="saved-note" style={styles.savedNote}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.savedText}>Tercihlerin kaydedildi. Yük pazarı bunlara göre güncellendi.</Text>
        </View>
      ) : null}
      {error ? <ErrorNote>{error instanceof ApiError ? error.message : 'Kaydedilemedi. Tekrar dene.'}</ErrorNote> : null}
      <PrimaryButton label="Tercihleri kaydet" disabled={blockers.length > 0} loading={loading} onPress={onSave} />
      {blockers.map((reason) => (
        <Text key={reason} style={styles.hint}>
          {reason}
        </Text>
      ))}
    </View>
  );
}

type ChipProps = { label: string; on: boolean; role: 'radio' | 'checkbox'; onPress: () => void };

function Chip({ label, on, role, onPress }: ChipProps) {
  return (
    <Tappable
      accessibilityRole={role}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Tappable>
  );
}

type SwitchRowProps = { label: string; hint: string; on: boolean; disabled: boolean; onPress: () => void };

function SwitchRow({ label, hint, on, disabled, onPress }: SwitchRowProps) {
  return (
    <Tappable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.switchRow, disabled && styles.off]}>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={styles.cardMeta}>{hint}</Text>
      </View>
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.thumb, on && styles.thumbOn]} />
      </View>
    </Tappable>
  );
}

function StepButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.stepButton} hitSlop={4}>
      <Text style={styles.stepText}>{label}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  plate: { flex: 1.4 },
  smallLabel: { marginTop: 16 },
  banner: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  bannerText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  sectionRow: { marginTop: 26, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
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
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  cardMeta: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vehicleIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { fontSize: 15, fontWeight: '600', color: colors.link },
  done: { marginTop: 12, alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center' },
  dropNote: { marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.link },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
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
  off: { opacity: 0.45 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  track: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.border, padding: 3 },
  trackOn: { backgroundColor: colors.accent },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.textSecondary },
  thumbOn: { marginLeft: 18, backgroundColor: colors.accentText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  adr: {
    width: '31%',
    flexGrow: 1,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  adrNumber: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  adrLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 24, fontWeight: '600', color: colors.text },
  distance: { fontSize: 28, fontWeight: '700', color: colors.text },
  after: { marginTop: 10 },
  save: { marginTop: 28, gap: 10 },
  savedNote: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  savedText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
