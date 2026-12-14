import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { fromIsoDate } from '@/features/onboarding/dates';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote, Screen, TextField, textStyles } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import {
  BoxIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  DiamondIcon,
  DropIcon,
  GlassIcon,
  LockIcon,
  SnowIcon,
  TrailerIcon,
  TruckIcon,
  WheatIcon,
} from '@/ui/icons';
import { StubButton, StubText } from '@/ui/StubButton';
import { Tappable } from '@/ui/Tappable';
import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';
import { withSuffix } from '@/ui/turkishSuffix';

import type { AdrDocumentState, CargoType, PreferencesView, Region } from './api';
import { allowedCargo, changeCount, evaluateForm, formActions, fromView, normalizePlate, type PreferencesForm } from './preferencesModel';
import { ADR, CARGO, DISTANCE_PRESETS, DISTANCE_STEP, MAX_DISTANCE, REGIONS, TRAILERS, distanceText, trailerLabel } from './texts';
import { usePreferences, useSavePreferences } from './usePreferences';

/** UC-01: şoförün aracı ve yük tercihleri (tasarım: Yön 1 · Yük tercihlerim). */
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
  const [saved, setSaved] = useState(() => fromView(view));
  const [editingVehicle, setEditingVehicle] = useState(view.vehicle === null);
  const save = useSavePreferences();
  const { blockers, input } = evaluateForm(form, view);

  const update: Update = (change) => {
    save.reset();
    setForm(change);
  };
  const onSave = () => {
    if (!input) return;
    save.mutate(input, {
      onSuccess: (result) => {
        setForm(fromView(result));
        setSaved(fromView(result));
        setEditingVehicle(false);
      },
    });
  };

  const header = (
    <DarkHero large title="Yük tercihlerim" backLabel="Geri dön" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <SummaryChips form={form} />
    </DarkHero>
  );
  const footer = (
    <SaveBar changes={changeCount(form, saved)} saved={save.isSuccess} error={save.error} blockers={blockers} loading={save.isPending} onSave={onSave} />
  );

  return (
    <WizardLayout header={header} footer={footer} page={0}>
      {pending ? <PendingBanner /> : null}
      <VehicleSection view={view} form={form} editing={editingVehicle} setEditing={setEditingVehicle} update={update} />
      <RegionSection form={form} update={update} />
      <DistanceSection form={form} update={update} />
      <CargoSection view={view} form={form} update={update} />
      <AdrSection state={view.adrDocument.state} validUntil={view.adrDocument.validUntil} form={form} update={update} />
    </WizardLayout>
  );
}

/** Başlıktaki özet: araç, yük türü, mesafe ve bölge sayısı. */
function SummaryChips({ form }: { form: PreferencesForm }) {
  const items = [
    form.trailer ? `${trailerLabel(form.trailer).replace(' dorse', '')} · ${form.capacity} t` : 'Araç yok',
    `${form.cargo.length} yük türü`,
    distanceText(form.maxDistanceKm),
    `${form.regions.length} bölge`,
  ];
  return (
    <View style={styles.summary}>
      {items.map((item) => (
        <Text key={item} style={styles.summaryChip}>
          {item}
        </Text>
      ))}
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

function SectionTitle({ children, right }: { children: string; right?: string }) {
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.section}>
        {children}
      </Text>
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


/** Bölge kutu haritası: kabaca Türkiye'deki yerlerine göre dizilmiş kutular. */
const REGION_ROWS: { type: Region; grow: number }[][] = [
  [
    { type: 'marmara', grow: 1 },
    { type: 'blackSea', grow: 1.8 },
  ],
  [
    { type: 'aegean', grow: 1 },
    { type: 'centralAnatolia', grow: 1.5 },
    { type: 'easternAnatolia', grow: 1 },
  ],
  [
    { type: 'mediterranean', grow: 2.2 },
    { type: 'southeasternAnatolia', grow: 1 },
  ],
];

function RegionSection({ form, update }: SectionProps) {
  return (
    <View>
      <SectionTitle right={`${form.regions.length} bölge`}>NEREDEN YÜKLERSİN</SectionTitle>
      <View style={styles.regionMap}>
        {REGION_ROWS.map((row) => (
          <View key={row[0].type} style={styles.regionRow}>
            {row.map(({ type, grow }) => (
              <RegionBox key={type} region={type} grow={grow} on={form.regions.includes(type)} onPress={() => update((f) => formActions.toggleRegion(f, type))} />
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.note}>Kutuya dokun, bölgeyi aç ya da kapat. Yükleme noktası seçili bölgelerde olan ilanlar gösterilir.</Text>
    </View>
  );
}

function RegionBox({ region, grow, on, onPress }: { region: Region; grow: number; on: boolean; onPress: () => void }) {
  const text = REGIONS.find((r) => r.type === region)!;
  return (
    <Tappable
      accessibilityRole="checkbox"
      accessibilityLabel={text.label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.region, { flexGrow: grow }, on ? styles.regionOn : styles.regionOff]}>
      <View style={styles.regionTop}>
        {on ? <CheckIcon size={14} color={colors.accent} strokeWidth={2.6} /> : null}
        <Text style={[styles.regionText, on && styles.regionTextOn]}>{text.short ?? text.label}</Text>
      </View>
      <Text style={[styles.regionSub, on && styles.regionSubOn]}>{on ? 'açık' : 'kapalı'}</Text>
    </Tappable>
  );
}

function DistanceSection({ form, update }: SectionProps) {
  const step = (delta: number) => update((f) => formActions.setDistance(f, f.maxDistanceKm + delta));
  const unlimited = form.maxDistanceKm >= MAX_DISTANCE;
  return (
    <View>
      <SectionTitle>TEK SEFERDE EN FAZLA</SectionTitle>
      <View style={styles.card}>
        <View style={styles.dial}>
          <Dial value={form.maxDistanceKm} />
          <View style={styles.dialCenter}>
            <Text testID="distance-value" accessibilityLabel={distanceText(form.maxDistanceKm)} style={[styles.dialValue, unlimited && styles.dialValueWide]}>
              {unlimited ? 'Sınırsız' : form.maxDistanceKm.toLocaleString('tr-TR')}
            </Text>
            {unlimited ? null : <Text style={styles.dialUnit}>km</Text>}
          </View>
          <View style={styles.dialEnds}>
            <StepButton label="−" a11y={`${DISTANCE_STEP} km azalt`} onPress={() => step(-DISTANCE_STEP)} />
            <StepButton label="+" a11y={`${DISTANCE_STEP} km artır`} onPress={() => step(DISTANCE_STEP)} />
          </View>
        </View>
        <View style={styles.presets}>
          {DISTANCE_PRESETS.map((km) => (
            <Tappable
              key={km}
              accessibilityRole="radio"
              accessibilityLabel={distanceText(km)}
              accessibilityState={{ checked: form.maxDistanceKm === km }}
              onPress={() => update((f) => formActions.setDistance(f, km))}
              style={[styles.preset, form.maxDistanceKm === km && styles.presetOn]}>
              <Text style={[styles.presetText, form.maxDistanceKm === km && styles.presetTextOn]}>{distanceText(km).replace(' km', '')}</Text>
            </Tappable>
          ))}
        </View>
        <Text style={styles.cardNote}>Hazır değere dokun ya da − / + ile {DISTANCE_STEP} km değiştir. Yolu bundan uzun ilanlar gösterilmez.</Text>
      </View>
    </View>
  );
}

const DIAL_W = 260;
const DIAL_R = 110;
const DIAL_STROKE = 16;

/** Yarım daire kadran: sol uçta 50 km, sağ uçta sınırsız. */
function Dial({ value }: { value: number }) {
  const t = Math.min(1, Math.max(0, (value - DISTANCE_STEP) / (MAX_DISTANCE - DISTANCE_STEP)));
  const cx = DIAL_W / 2;
  const cy = DIAL_R + DIAL_STROKE / 2;
  const angle = Math.PI * (1 - t);
  const x = cx + DIAL_R * Math.cos(angle);
  const y = cy - DIAL_R * Math.sin(angle);
  const start = `M ${cx - DIAL_R} ${cy}`;
  return (
    <Svg width={DIAL_W} height={cy + DIAL_STROKE / 2} aria-hidden>
      <Path d={`${start} A ${DIAL_R} ${DIAL_R} 0 0 1 ${cx + DIAL_R} ${cy}`} stroke={colors.border} strokeWidth={DIAL_STROKE} strokeLinecap="round" fill="none" />
      {t > 0 ? <Path d={`${start} A ${DIAL_R} ${DIAL_R} 0 0 1 ${x} ${y}`} stroke={colors.accent} strokeWidth={DIAL_STROKE} strokeLinecap="round" fill="none" /> : null}
      <Circle cx={x} cy={y} r={12} fill={colors.ink} stroke={colors.surface} strokeWidth={3} />
    </Svg>
  );
}

const CARGO_ICONS: Record<CargoType, typeof BoxIcon> = {
  generalPallet: BoxIcon,
  dryFood: WheatIcon,
  fragile: GlassIcon,
  highValue: DiamondIcon,
  coldChain: SnowIcon,
  oversize: TrailerIcon,
  liquidBulk: DropIcon,
};

function CargoSection({ view, form, update }: SectionProps & { view: PreferencesView }) {
  const allowed = allowedCargo(view, form.trailer);
  return (
    <View>
      <SectionTitle right={`${form.cargo.length} seçili`}>NE TAŞIRSIN</SectionTitle>
      <View style={styles.cargoGrid}>
        {CARGO.map((cargo) => {
          const ok = allowed.includes(cargo.type);
          return (
            <CargoBox
              key={cargo.type}
              type={cargo.type}
              label={cargo.label}
              short={cargo.short}
              hint={ok ? cargo.hint : `${cargo.hint} · aracınla taşınamaz`}
              on={ok && form.cargo.includes(cargo.type)}
              disabled={!ok}
              onPress={() => update((f) => formActions.toggleCargo(f, cargo.type))}
            />
          );
        })}
      </View>
      <Text style={styles.note}>{form.trailer === null ? 'Önce dorse tipini seç.' : `Kilitliler ${trailerLabel(form.trailer).toLocaleLowerCase('tr-TR')} ile taşınamaz.`}</Text>
    </View>
  );
}

type CargoBoxProps = { type: CargoType; label: string; short: string; hint: string; on: boolean; disabled: boolean; onPress: () => void };

function CargoBox({ type, label, short, hint, on, disabled, onPress }: CargoBoxProps) {
  const Icon = CARGO_ICONS[type];
  const tint = on ? colors.accent : disabled ? colors.disabled : colors.text;
  return (
    <Tappable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.cargo, on && styles.cargoOn, disabled && styles.cargoOff]}>
      <View style={styles.cargoCorner}>
        {on ? (
          <View style={styles.cargoCheck}>
            <CheckIcon size={12} color={colors.accentText} strokeWidth={3} />
          </View>
        ) : null}
        {disabled ? <LockIcon size={13} color={colors.disabled} /> : null}
      </View>
      <Icon size={24} color={tint} />
      <Text style={[styles.cargoText, on && styles.cargoTextOn, disabled && styles.cargoTextOff]} numberOfLines={1}>
        {short}
      </Text>
    </Tappable>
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
  if (state !== 'valid') return <AdrLocked state={state} />;
  return (
    <View>
      <SectionTitle right={`${form.adr.length} / 9 sınıf`}>TEHLİKELİ MADDE (ADR)</SectionTitle>
      <View style={styles.card}>
        <View style={styles.grid}>
          {ADR.map((adr) => (
            <Tappable
              key={adr.type}
              accessibilityRole="checkbox"
              accessibilityLabel={`ADR sınıf ${adr.number} ${adr.label}`}
              accessibilityState={{ checked: form.adr.includes(adr.type) }}
              onPress={() => update((f) => formActions.toggleAdr(f, adr.type))}
              style={[styles.adr, form.adr.includes(adr.type) && styles.adrOn]}>
              <Text style={[styles.adrNumber, form.adr.includes(adr.type) && styles.adrNumberOn]}>Sınıf {adr.number}</Text>
              <Text style={[styles.adrLabel, form.adr.includes(adr.type) && styles.adrLabelOn]}>{adr.label}</Text>
            </Tappable>
          ))}
        </View>
        <View style={styles.inline}>
          <CheckIcon size={16} color={colors.success} />
          <Text style={styles.cardNote}>
            ADR belgen onaylı{validUntil ? ` · ${withSuffix(fromIsoDate(validUntil), 'dative')} kadar geçerli` : ''}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** ADR kilit şeridi: belge onaylı değilken sınıflar yerine görünür; dokununca Belgelerim açılır. */
function AdrLocked({ state }: { state: Exclude<AdrDocumentState, 'valid'> }) {
  const router = useRouter();
  const content = (
    <>
      <View style={styles.lockIcon}>
        <LockIcon size={20} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.lockTitle}>Tehlikeli madde (ADR) kapalı</Text>
        <Text style={styles.lockText}>{ADR_LOCKED[state]}</Text>
      </View>
    </>
  );
  if (state === 'pending') {
    return <View style={[styles.lock, styles.after]}>{content}</View>;
  }
  return (
    <Tappable accessibilityRole="button" accessibilityLabel="ADR belgesi yükle" accessibilityHint={ADR_LOCKED[state]} onPress={() => router.push('/belgelerim')} style={[styles.lock, styles.after]}>
      {content}
      <ChevronRightIcon size={18} color={colors.accent} />
    </Tappable>
  );
}

type SaveProps = { changes: number; saved: boolean; error: Error | null; blockers: string[]; loading: boolean; onSave: () => void };

function SaveBar({ changes, saved, error, blockers, loading, onSave }: SaveProps) {
  return (
    <View style={styles.save}>
      {saved ? (
        <View testID="saved-note" style={styles.savedNote}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.savedText}>Tercihlerin kaydedildi. Yük pazarı bunlara göre güncellendi.</Text>
        </View>
      ) : null}
      {error ? <ErrorNote>{error instanceof ApiError ? error.message : 'Kaydedilemedi. Tekrar dene.'}</ErrorNote> : null}
      {blockers.map((reason) => (
        <Text key={reason} style={styles.hint}>
          {reason}
        </Text>
      ))}
      <StubButton
        label="Kaydet"
        accessibilityLabel="Tercihleri kaydet"
        disabled={blockers.length > 0}
        loading={loading}
        onPress={onSave}
        stub={<StubText title={changes > 0 ? String(changes) : '—'} sub={changes > 0 ? 'değişiklik' : 'değişiklik yok'} tone={changes > 0 ? 'live' : 'plain'} />}
      />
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
  row: { flexDirection: 'row', gap: 10 },
  plate: { flex: 1.4 },
  smallLabel: { marginTop: 16 },
  summary: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.inkRaised,
    color: colors.inkText,
    fontSize: 13,
    fontWeight: '700',
  },
  banner: { flexDirection: 'row', gap: 8, padding: 12, marginBottom: 4, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  bannerText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  sectionRow: { marginTop: 22, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  sectionRight: { fontSize: 13, fontWeight: '700', color: colors.link },
  card: { padding: 16, gap: 12, borderRadius: 24, backgroundColor: colors.surface },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  cardNote: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
  note: { marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vehicleIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: 15, fontWeight: '700', color: colors.link },
  done: { marginTop: 8, alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  dropNote: { marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.link },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.inkText },
  regionMap: { gap: 6 },
  regionRow: { flexDirection: 'row', gap: 6 },
  region: { flexBasis: 0, minHeight: 72, padding: 10, borderRadius: 14, justifyContent: 'space-between' },
  regionOn: { backgroundColor: colors.ink },
  regionOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  regionTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  regionText: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  regionTextOn: { color: colors.inkText },
  regionSub: { fontSize: 12, color: colors.textMuted },
  regionSubOn: { color: colors.accent },
  dial: { alignItems: 'center' },
  dialCenter: { position: 'absolute', top: 58, alignItems: 'center' },
  dialValue: { fontSize: 44, lineHeight: 50, fontWeight: '800', letterSpacing: -1, color: colors.text },
  dialValueWide: { fontSize: 32, lineHeight: 50 },
  dialUnit: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  dialEnds: { position: 'absolute', left: 0, right: 0, bottom: -6, flexDirection: 'row', justifyContent: 'space-between' },
  presets: { flexDirection: 'row', gap: 8, marginTop: 10 },
  preset: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  presetOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  presetText: { fontSize: 15, fontWeight: '700', color: colors.text },
  presetTextOn: { color: colors.inkText },
  cargoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cargo: { width: '31.5%', minHeight: 96, padding: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  cargoOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  cargoOff: { backgroundColor: colors.border, borderColor: colors.border },
  cargoCorner: { position: 'absolute', top: 8, right: 8 },
  cargoCheck: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  cargoText: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
  cargoTextOn: { color: colors.inkText },
  cargoTextOff: { color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  adr: { width: '31%', flexGrow: 1, minHeight: 52, paddingVertical: 8, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  adrOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  adrNumber: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  adrNumberOn: { color: colors.accent },
  adrLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  adrLabelOn: { color: colors.inkText },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  after: { marginTop: 22 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 14, borderRadius: 20, backgroundColor: colors.ink },
  lockIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.inkRaised, alignItems: 'center', justifyContent: 'center' },
  lockTitle: { fontSize: 16, fontWeight: '800', color: colors.inkText },
  lockText: { fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '600', color: colors.text },
  save: { gap: 8 },
  savedNote: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.successSoft },
  savedText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
