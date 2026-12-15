import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { fromIsoDate } from '@/features/onboarding/dates';
import { WizardLayout } from '@/features/listings/ListingUi';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote, PrimaryButton, Screen, TextField } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { CheckIcon, ChevronRightIcon, ClockIcon, LockIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';
import { withSuffix } from '@/ui/turkishSuffix';

import type { AdrDocumentState, PreferencesView } from './api';
import {
  adrSummary,
  allowedCargo,
  cargoSummary,
  distanceSummary,
  evaluateForm,
  formActions,
  fromView,
  parseCapacity,
  previewInput,
  regionSummary,
  vehicleBlockers,
  vehicleSummary,
  type PreferencesForm,
  type Summary,
} from './preferencesModel';
import { ADR, CARGO, DISTANCE_PRESETS, DISTANCE_STEP, REGIONS, TRAILERS, distanceText } from './texts';
import { usePreferences, usePreferencesPreview, useSavePreferences } from './usePreferences';
import { Tappable } from '@/ui/Tappable';
import { Toggle } from '@/ui/Toggle';

/**
 * UC-01: şoförün aracı ve yük tercihleri (tasarım: Yük tercihlerim). Tercihler tek bir bilette özetlenir; satıra
 * dokununca alttan açılan pencerede değiştirilir ve "Uygula" ile hemen kaydedilir. Pencerede, kaydetmeden önce
 * kaç ilanın uyacağı görünür.
 */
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
  return <PreferencesTicket view={preferences.data} />;
}

type SheetKind = 'vehicle' | 'cargo' | 'adr' | 'distance' | 'regions';

function PreferencesTicket({ view }: { view: PreferencesView }) {
  const router = useRouter();
  const status = useAuthStore((state) => state.user?.status);
  const pending = status === 'pendingApproval';
  const [form, setForm] = useState(() => fromView(view));
  // Aracı olmayan şoför önce aracını ekler (UC-01 adım 2).
  const [sheet, setSheet] = useState<SheetKind | null>(view.vehicle === null ? 'vehicle' : null);
  const save = useSavePreferences();
  const { blockers } = evaluateForm(form, view);
  const preview = usePreferencesPreview(view.vehicle ? previewInput(form, view) : null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  /** Pencerede yapılan değişiklik bilete yazılır; tercihler tamsa hemen kaydedilir. */
  const apply = (draft: PreferencesForm) => {
    setSheet(null);
    setForm(draft);
    save.reset();
    const { input } = evaluateForm(draft, view);
    if (input) save.mutate(input, { onSuccess: (saved) => setForm({ ...fromView(saved), dropNote: draft.dropNote }) });
  };

  const rows: { kind: SheetKind; label: string; summary: Summary }[] = [
    { kind: 'vehicle', label: 'ARACIM', summary: vehicleSummary(form) },
    { kind: 'cargo', label: 'YÜK TÜRLERİ', summary: cargoSummary(form, view) },
    { kind: 'adr', label: 'TEHLİKELİ MADDE', summary: adrSummary(form, view) },
    { kind: 'distance', label: 'MESAFE', summary: distanceSummary(form) },
    { kind: 'regions', label: 'BÖLGELER', summary: regionSummary(form) },
  ];

  const header = (
    <DarkHero backLabel="Geri dön" onBack={back} title="Yük tercihlerim" large overlap>
      <Text style={heroText.line}>Pazarı bu bilete göre süzüyoruz. Bir satıra dokun, değiştir.</Text>
    </DarkHero>
  );

  return (
    <WizardLayout header={header} page={0}>
      <View style={styles.ticket}>
        {rows.map((row, i) => (
          <TicketRow key={row.kind} label={row.label} summary={row.summary} first={i === 0} onPress={() => setSheet(row.kind)} />
        ))}
      </View>

      {form.dropNote ? <Text style={styles.dropNote}>{form.dropNote}</Text> : null}
      {pending ? <PendingBanner /> : null}
      <MatchLine count={view.vehicle ? preview.data?.matchingListings : undefined} canBrowse={status === 'active'} onBrowse={() => router.push('/pazar')} />
      <SaveState saving={save.isPending} saved={save.isSuccess} error={save.error} blockers={blockers} />

      <PreferenceSheet kind={sheet} view={view} form={form} onApply={apply} onClose={() => setSheet(null)} onUploadAdr={() => router.push('/belgelerim')} />
    </WizardLayout>
  );
}

function TicketRow({ label, summary, first, onPress }: { label: string; summary: Summary; first: boolean; onPress: () => void }) {
  return (
    <Tappable
      feedback="fade"
      accessibilityRole="button"
      accessibilityLabel={`${label.toLocaleLowerCase('tr-TR')}: ${summary.value}, ${summary.hint}. Değiştir`}
      onPress={onPress}
      style={[styles.row, !first && styles.rowDivider]}>
      <View style={styles.flex}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={[styles.rowValue, summary.muted && styles.rowValueMuted]} numberOfLines={1}>
          {summary.value}
        </Text>
        <Text style={styles.rowHint}>{summary.hint}</Text>
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Tappable>
  );
}

function MatchLine({ count, canBrowse, onBrowse }: { count: number | undefined; canBrowse: boolean; onBrowse: () => void }) {
  if (count === undefined) return null;
  return (
    <View testID="match-line" style={styles.match}>
      <Text style={styles.matchText}>
        <Text style={styles.matchCount}>{count}</Text> ilan bu bilete uyuyor
      </Text>
      {canBrowse ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={onBrowse} hitSlop={12}>
          <Text style={styles.matchLink}>Pazarda gör ›</Text>
        </Tappable>
      ) : null}
    </View>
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

function SaveState({ saving, saved, error, blockers }: { saving: boolean; saved: boolean; error: Error | null; blockers: string[] }) {
  return (
    <View style={styles.saveState}>
      {saving ? <ActivityIndicator color={colors.accent} /> : null}
      {saved ? (
        <View testID="saved-note" style={styles.savedNote}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.savedText}>Kaydedildi. Yük pazarı bu bilete göre güncellendi.</Text>
        </View>
      ) : null}
      {error ? <ErrorNote>{error instanceof ApiError ? error.message : 'Kaydedilemedi. Tekrar dene.'}</ErrorNote> : null}
      {blockers.length > 0 ? (
        <View testID="blockers" style={styles.blockers}>
          <Text style={styles.blockersTitle}>Kaydetmek için tamamla:</Text>
          {blockers.map((reason) => (
            <Text key={reason} style={styles.hint}>
              · {reason}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

type SheetProps = {
  kind: SheetKind | null;
  view: PreferencesView;
  form: PreferencesForm;
  onApply: (draft: PreferencesForm) => void;
  onClose: () => void;
  onUploadAdr: () => void;
};

/** Alttan açılan pencere; bilet değişmeden kopyası üzerinde çalışır, "Uygula" ile bilete yazılır. */
function PreferenceSheet({ kind, ...props }: SheetProps) {
  return (
    <Modal visible={kind !== null} transparent animationType="slide" onRequestClose={props.onClose}>
      {kind ? <SheetBody kind={kind} {...props} /> : null}
    </Modal>
  );
}

const SHEET_TITLES: Record<SheetKind, string> = {
  vehicle: 'Aracın',
  cargo: 'Ne taşırsın?',
  adr: 'Tehlikeli madde',
  distance: 'Ne kadar uzağa?',
  regions: 'Hangi bölgeler?',
};

function SheetBody({ kind, view, form, onApply, onClose, onUploadAdr }: SheetProps & { kind: SheetKind }) {
  const [draft, setDraft] = useState(form);
  const preview = usePreferencesPreview(previewInput(draft, view));
  const update = (change: (f: PreferencesForm) => PreferencesForm) => setDraft(change);
  const blocked = kind === 'vehicle' && vehicleBlockers(draft, parseCapacity(draft.capacity)).length > 0;
  const count = preview.data?.matchingListings;

  return (
    <View style={styles.backdrop}>
      <Tappable feedback="none" accessibilityLabel="Pencereyi kapat" onPress={onClose} style={styles.flex} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.sheetHead}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {SHEET_TITLES[kind]}
          </Text>
          <Text style={styles.sheetRight}>{sheetRight(kind, draft)}</Text>
        </View>
        <ScrollView style={styles.sheetScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {kind === 'vehicle' ? <VehicleFields view={view} draft={draft} update={update} /> : null}
          {kind === 'cargo' ? <CargoFields view={view} draft={draft} update={update} /> : null}
          {kind === 'adr' ? <AdrFields state={view.adrDocument.state} validUntil={view.adrDocument.validUntil} draft={draft} update={update} onUpload={onUploadAdr} /> : null}
          {kind === 'distance' ? <DistanceFields draft={draft} update={update} /> : null}
          {kind === 'regions' ? <RegionFields draft={draft} update={update} /> : null}
        </ScrollView>
        <View style={styles.sheetFooter}>
          <PrimaryButton label={count === undefined ? 'Uygula' : `Uygula · ${count} ilan`} disabled={blocked} onPress={() => onApply(draft)} />
        </View>
      </SafeAreaView>
    </View>
  );
}

function sheetRight(kind: SheetKind, draft: PreferencesForm): string {
  if (kind === 'cargo') return `${draft.cargo.length} seçili`;
  if (kind === 'adr') return `${draft.adr.length} / ${ADR.length} sınıf`;
  if (kind === 'regions') return `${draft.regions.length} seçili`;
  return '';
}

type FieldsProps = { draft: PreferencesForm; update: (change: (f: PreferencesForm) => PreferencesForm) => void };

function VehicleFields({ view, draft, update }: FieldsProps & { view: PreferencesView }) {
  const problems = vehicleBlockers(draft, parseCapacity(draft.capacity));
  return (
    <View style={styles.fields}>
      <View style={styles.inline}>
        <View style={styles.plate}>
          <TextField
            label="Plaka"
            value={draft.plate}
            onChangeText={(text) => update((f) => formActions.setPlate(f, text.toUpperCase()))}
            autoCapitalize="characters"
            placeholder="16 MK 482"
            maxLength={12}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="Kapasite (t)"
            value={draft.capacity}
            onChangeText={(text) => update((f) => formActions.setCapacity(f, text))}
            keyboardType="decimal-pad"
            placeholder="26"
            maxLength={5}
          />
        </View>
      </View>
      <Text style={styles.fieldLabel}>Dorse tipi</Text>
      <View style={styles.chips}>
        {TRAILERS.map((trailer) => (
          <Chip
            key={trailer.type}
            label={trailer.label}
            on={draft.trailer === trailer.type}
            role="radio"
            onPress={() => update((f) => formActions.pickTrailer(f, trailer.type, allowedCargo(view, trailer.type)))}
          />
        ))}
      </View>
      {draft.dropNote ? <Text style={styles.dropNote}>{draft.dropNote}</Text> : null}
      {problems.map((reason) => (
        <Text key={reason} style={styles.hint}>
          {reason}
        </Text>
      ))}
    </View>
  );
}

function CargoFields({ view, draft, update }: FieldsProps & { view: PreferencesView }) {
  const allowed = allowedCargo(view, draft.trailer);
  return (
    <View>
      {draft.trailer === null ? <Text style={styles.hint}>Önce aracını ekle; dorse tipine göre taşınabilen yükler açılır.</Text> : null}
      {CARGO.map((cargo, i) => {
        const ok = allowed.includes(cargo.type);
        return (
          <SwitchRow
            key={cargo.type}
            first={i === 0}
            label={cargo.label}
            hint={ok ? cargo.hint : `${cargo.hint} · aracınla taşınamaz`}
            on={ok && draft.cargo.includes(cargo.type)}
            disabled={!ok}
            onPress={() => update((f) => formActions.toggleCargo(f, cargo.type))}
          />
        );
      })}
    </View>
  );
}

const ADR_LOCKED: Record<Exclude<AdrDocumentState, 'valid'>, string> = {
  none: 'Tehlikeli madde taşımak için geçerli ADR belgesi gerekir.',
  pending: 'ADR belgen inceleniyor; onaylanınca sınıfları seçebilirsin.',
  rejected: 'ADR belgen reddedildi; yeniden yükleyip onay almalısın.',
  expired: 'ADR belgenin süresi doldu; yenisini yükle.',
};

type AdrProps = FieldsProps & { state: AdrDocumentState; validUntil: string | null; onUpload: () => void };

function AdrFields({ state, validUntil, draft, update, onUpload }: AdrProps) {
  const unlocked = state === 'valid';
  return (
    <View style={styles.fields}>
      {unlocked ? (
        <View style={styles.inlineCenter}>
          <CheckIcon size={16} color={colors.success} />
          <Text style={styles.hint}>ADR belgen onaylı{validUntil ? ` · ${withSuffix(fromIsoDate(validUntil), 'dative')} kadar geçerli` : ''}</Text>
        </View>
      ) : (
        <View style={styles.locked}>
          <LockIcon size={18} color={colors.textMuted} />
          <Text style={[styles.hint, styles.flex]}>{ADR_LOCKED[state]}</Text>
        </View>
      )}
      <View style={styles.grid}>
        {ADR.map((adr) => (
          <Tappable
            key={adr.type}
            accessibilityRole="checkbox"
            accessibilityLabel={`ADR sınıf ${adr.number} ${adr.label}`}
            accessibilityState={{ checked: unlocked && draft.adr.includes(adr.type), disabled: !unlocked }}
            disabled={!unlocked}
            onPress={() => update((f) => formActions.toggleAdr(f, adr.type))}
            style={[styles.adr, unlocked && draft.adr.includes(adr.type) && styles.chipOn, !unlocked && styles.off]}>
            <Text style={styles.adrNumber}>Sınıf {adr.number}</Text>
            <Text style={styles.adrLabel}>{adr.label}</Text>
          </Tappable>
        ))}
      </View>
      {!unlocked && state !== 'pending' ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={onUpload} style={styles.linkButton} hitSlop={6}>
          <Text style={styles.link}>ADR belgesi yükle ›</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

function DistanceFields({ draft, update }: FieldsProps) {
  const step = (delta: number) => update((f) => formActions.setDistance(f, f.maxDistanceKm + delta));
  return (
    <View style={styles.fields}>
      <View style={styles.stepper}>
        <StepButton label="−" a11y={`${DISTANCE_STEP} km azalt`} onPress={() => step(-DISTANCE_STEP)} />
        <Text testID="distance-value" style={styles.distance}>
          {distanceText(draft.maxDistanceKm)}
        </Text>
        <StepButton label="+" a11y={`${DISTANCE_STEP} km artır`} onPress={() => step(DISTANCE_STEP)} />
      </View>
      <View style={styles.chips}>
        {DISTANCE_PRESETS.map((km) => (
          <Chip key={km} label={distanceText(km)} on={draft.maxDistanceKm === km} role="radio" onPress={() => update((f) => formActions.setDistance(f, km))} />
        ))}
      </View>
      <Text style={styles.hint}>Yükleme ile teslim arası yol mesafesi bundan uzun olan ilanlar gösterilmez.</Text>
    </View>
  );
}

function RegionFields({ draft, update }: FieldsProps) {
  return (
    <View style={styles.fields}>
      <View style={styles.chips}>
        {REGIONS.map((region) => (
          <Chip
            key={region.type}
            label={region.label}
            on={draft.regions.includes(region.type)}
            role="checkbox"
            onPress={() => update((f) => formActions.toggleRegion(f, region.type))}
          />
        ))}
      </View>
      <Text style={styles.hint}>Yükleme ve teslim noktası seçtiğin bölgelerde olan ilanlar gösterilir.</Text>
    </View>
  );
}

type ChipProps = { label: string; on: boolean; role: 'radio' | 'checkbox'; onPress: () => void };

function Chip({ label, on, role, onPress }: ChipProps) {
  return (
    <Tappable accessibilityRole={role} accessibilityState={{ checked: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Tappable>
  );
}

type SwitchRowProps = { label: string; hint: string; on: boolean; disabled: boolean; first: boolean; onPress: () => void };

/** Tasarımdaki anahtar: koyu ray, sarı topuz; dorseye uymayan satır kilitli ve soluk. */
function SwitchRow({ label, hint, on, disabled, first, onPress }: SwitchRowProps) {
  return (
    <Tappable
      feedback="fade"
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.switchRow, !first && styles.rowDividerSolid]}>
      <View style={styles.flex}>
        <Text style={[styles.switchLabel, disabled && styles.switchLabelOff]}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      {disabled ? (
        <View style={styles.lockedToggle}>
          <View style={styles.lockedThumb}>
            <LockIcon size={12} color={colors.textMuted} />
          </View>
        </View>
      ) : (
        <Toggle on={on} width={64} height={38} trackOn={colors.ink} thumbOn={colors.accent} thumbOff={colors.surface} />
      )}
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
  flex: { flex: 1 },
  ticket: { marginTop: -96, paddingHorizontal: 18, borderRadius: radius.sheet, backgroundColor: colors.surface, ...shadow, shadowOpacity: 0.16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, minHeight: 72 },
  rowDivider: { borderTopWidth: 1.5, borderStyle: 'dashed', borderTopColor: colors.border },
  rowDividerSolid: { borderTopWidth: 1, borderTopColor: colors.border },
  rowLabel: { fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  rowValue: { marginTop: 2, fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  rowValueMuted: { color: colors.textMuted },
  rowHint: { fontSize: 14, color: colors.textMuted },
  match: { marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 16, borderRadius: radius.xl, backgroundColor: colors.ink },
  matchText: { flex: 1, fontSize: 15, color: colors.inkMuted },
  matchCount: { fontSize: 20, fontWeight: '800', color: colors.accent },
  link: { fontSize: 15, fontWeight: '700', color: colors.link },
  matchLink: { fontSize: 15, fontWeight: '700', color: colors.accent },
  dropNote: { marginTop: 12, fontSize: 13, lineHeight: 18, color: colors.link },
  banner: { marginTop: 16, flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  bannerText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  saveState: { marginTop: 14, gap: 10 },
  savedNote: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.successSoft },
  savedText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  blockers: { gap: 2, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  blockersTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  hint: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(27,29,33,0.45)' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: radius.sheet + 4, borderTopRightRadius: radius.sheet + 4, backgroundColor: colors.surface, paddingHorizontal: 22 },
  handle: { alignSelf: 'center', marginTop: 10, width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border },
  sheetHead: { marginTop: 14, marginBottom: 6, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { flex: 1, fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  sheetRight: { fontSize: 15, color: colors.textMuted },
  sheetScroll: { flexGrow: 0 },
  sheetFooter: { paddingTop: 12, paddingBottom: 12 },
  fields: { gap: 12, paddingBottom: 6 },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  inline: { flexDirection: 'row', gap: 10 },
  inlineCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  plate: { flex: 1.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.link },
  off: { opacity: 0.45 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10 },
  switchLabel: { fontSize: 18, fontWeight: '700', color: colors.text },
  switchLabelOff: { color: colors.disabled },
  lockedToggle: { width: 64, height: 38, borderRadius: 19, padding: 4, backgroundColor: colors.border },
  lockedThumb: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  locked: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.background },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  adr: { width: '31%', flexGrow: 1, minHeight: 52, paddingVertical: 8, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  adrNumber: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  adrLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  linkButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 24, fontWeight: '600', color: colors.text },
  distance: { fontSize: 28, fontWeight: '700', color: colors.text },
});
