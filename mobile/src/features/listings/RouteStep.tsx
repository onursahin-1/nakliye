import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text, TextInput } from '@/ui/Text';
import { CheckIcon, SearchIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import type { District, Pin, Province, QuoteView } from './api';
import { decimal, km, routeText } from './format';
import { Mark } from './ListingUi';
import type { ListingDraft, StopDraft } from './listingModel';
import { checkPin } from './mapPickerModel';
import { MapPicker } from './MapPicker';
import { PlaceSheet } from './PlaceSheet';
import { Tappable } from '@/ui/Tappable';

type StopKey = 'pickup' | 'delivery';

type Props = {
  draft: ListingDraft;
  provinces: Province[];
  pickup: District | null;
  delivery: District | null;
  quote: QuoteView | undefined;
  quoteLoading: boolean;
  onChange: (key: StopKey, update: (stop: StopDraft) => StopDraft) => void;
  onSwap: () => void;
};

/**
 * Adım 1: yükleme (A) ve teslim (B) tek rota kartında, aralarında yerleri değiştiren düğme;
 * altta mesafe ve yol süresi şeridi (tasarım: B3+ "Nereden nereye").
 */
export function RouteStep({ draft, provinces, pickup, delivery, quote, quoteLoading, onChange, onSwap }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <StopBlock kind="A" title="Yükleme yeri" stop={draft.pickup} district={pickup} provinces={provinces} onChange={(update) => onChange('pickup', update)} />
        <SwapRow disabled={!pickup && !delivery} onSwap={onSwap} />
        <StopBlock kind="B" title="Teslim yeri" stop={draft.delivery} district={delivery} provinces={provinces} onChange={(update) => onChange('delivery', update)} />
      </View>
      <RouteStrip quote={quote} loading={quoteLoading} />
    </View>
  );
}

type StopProps = {
  kind: 'A' | 'B';
  title: string;
  stop: StopDraft;
  district: District | null;
  provinces: Province[];
  onChange: (update: (stop: StopDraft) => StopDraft) => void;
};

function StopBlock({ kind, title, stop, district, provinces, onChange }: StopProps) {
  const [sheet, setSheet] = useState<'place' | 'map' | null>(null);
  const close = () => setSheet(null);
  const place = district ? `${district.provinceName} › ${district.name}` : null;
  const a = kind === 'A';

  return (
    <View style={styles.block}>
      <View style={styles.rail}>
        <Mark kind={kind} size={36} />
        {a ? <View style={styles.dashed} /> : null}
      </View>
      <View style={styles.fields}>
        <Tappable
          feedback="fade"
          accessibilityRole="button"
          accessibilityLabel={`${title}: ${place ?? 'İl ya da ilçe seç'}`}
          onPress={() => setSheet('place')}
          style={styles.place}>
          <View style={styles.flex}>
            <Text style={styles.caption}>{a ? 'YÜKLEME' : 'TESLİM'}</Text>
            <Text style={[styles.placeValue, !place && styles.placeholder]} numberOfLines={1}>
              {district ? `${district.provinceName} · ${district.name}` : 'İl ya da ilçe ara'}
            </Text>
          </View>
          {district ? <CheckIcon size={20} color={colors.success} /> : <SearchIcon size={20} color={colors.textMuted} />}
        </Tappable>
        <View style={styles.address}>
          <BuildingGlyph />
          <TextInput
            accessibilityLabel={`${title} açık adres`}
            value={stop.address}
            onChangeText={(address) => onChange((s) => ({ ...s, address }))}
            placeholder="Açık adres: sokak, numara, OSB"
            placeholderTextColor={colors.disabled}
            maxLength={300}
            style={styles.addressInput}
          />
        </View>
        {district ? <PinRow district={district} pin={stop.pin} onOpen={() => setSheet('map')} /> : null}
      </View>

      <PlaceSheet
        visible={sheet === 'place'}
        title={title}
        provinces={provinces}
        selectedId={stop.districtId}
        onClose={close}
        onSelect={(d) => {
          close();
          onChange((s) => (d.id === s.districtId ? s : { ...s, provinceCode: d.provinceCode, districtId: d.id, pin: null }));
        }}
      />
      {district ? (
        <MapPicker
          visible={sheet === 'map'}
          title={`${title} · ${district.name}, ${district.provinceName}`}
          district={district}
          pin={stop.pin}
          onClose={close}
          onSave={(pin) => {
            close();
            onChange((s) => ({ ...s, pin }));
          }}
        />
      ) : null}
    </View>
  );
}

/** A ile B arasındaki ince çizgi ve sağında yerleri değiştiren yuvarlak düğme. */
function SwapRow({ disabled, onSwap }: { disabled: boolean; onSwap: () => void }) {
  return (
    <View style={styles.block}>
      <View style={styles.rail}>
        <View style={styles.dashedFull} />
      </View>
      <View style={styles.swapLine}>
        <View style={styles.hairline} />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Yükleme ve teslim yerini değiştir"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onSwap}
          style={[styles.swap, disabled && styles.swapDisabled]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
          </Svg>
        </Tappable>
      </View>
    </View>
  );
}

function BuildingGlyph() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.textMuted} strokeWidth={2} strokeLinecap="round">
      <Path d="M3 21h18M5 21V8l7-5 7 5v13" />
    </Svg>
  );
}

function PinRow({ district, pin, onOpen }: { district: District; pin: Pin | null; onOpen: () => void }) {
  const away = pin ? checkPin(district, pin).km : 0;
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={pin ? 'Konumu değiştir' : 'Haritada düzelt'} onPress={onOpen} style={styles.pin}>
      <View style={[styles.pinDot, pin && styles.pinDotOn]} />
      <Text style={styles.pinText} numberOfLines={1}>
        {pin ? `Haritadan seçildi · merkeze ${decimal(away)} km` : 'Konum: ilçe merkezi'}
      </Text>
      <Text style={styles.link}>{pin ? 'Değiştir' : 'Haritada düzelt'}</Text>
    </Tappable>
  );
}

/** Mesafenin nereden geldiği: OSRM karayolu ölçümü ya da kuş uçuşu tahmini (FR-06). */
export function distanceNote(quote: QuoteView): string {
  return quote.distanceMethod === 'road'
    ? `Karayolu mesafesi (OSRM) · kuş uçuşu ${km(quote.straightKm)}`
    : `Kuş uçuşu ${km(quote.straightKm)} × 1,25 · gerçek yol biraz farklı olabilir`;
}

/** Koyu şerit: mesafe ve yol süresi; teslim saatini önerirken bu süre kullanılır. */
function RouteStrip({ quote, loading }: { quote: QuoteView | undefined; loading: boolean }) {
  const text = quote ? routeText(quote) : loading ? 'Mesafe hesaplanıyor…' : 'Mesafe iki yer seçilince hesaplanır';
  return (
    <View style={styles.strip}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth={2} strokeLinecap="round">
        <Path d="M4 19c4-1 4-13 8-14s4 13 8 14" />
      </Svg>
      <View style={styles.flex}>
        <Text testID="route-summary" style={styles.stripText}>
          {text}
        </Text>
        <Text style={styles.stripSmall}>{quote ? distanceNote(quote) : 'Yol süresi, teslim saatinin yetişip yetişmediğini denetlemekte kullanılır.'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { marginTop: 16, gap: 14 },
  card: { paddingHorizontal: 14, paddingVertical: 14, borderRadius: 24, backgroundColor: colors.surface, ...shadow },
  block: { flexDirection: 'row' },
  rail: { width: 36, marginRight: 12, alignItems: 'center' },
  dashed: { flex: 1, width: 0, marginTop: 6, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  dashedFull: { flex: 1, width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  fields: { flex: 1, gap: 8, paddingBottom: 2 },
  place: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  caption: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  placeValue: { fontSize: 18, fontWeight: '700', color: colors.text },
  placeholder: { color: colors.disabled, fontWeight: '500' },
  address: { minHeight: 44, paddingLeft: 12, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressInput: { flex: 1, minHeight: 44, paddingRight: 12, fontSize: 15, color: colors.text },
  pin: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pinDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.textMuted },
  pinDotOn: { borderColor: colors.success, backgroundColor: colors.success },
  pinText: { flex: 1, fontSize: 13, color: colors.textSecondary },
  link: { fontSize: 13, fontWeight: '700', color: colors.link },
  swapLine: { flex: 1, height: 36, justifyContent: 'center' },
  hairline: { height: 1, marginRight: 52, backgroundColor: colors.border },
  swap: { position: 'absolute', right: 4, top: -4, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  swapDisabled: { opacity: 0.35 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.xl, backgroundColor: colors.ink },
  stripText: { fontSize: 16, fontWeight: '700', color: colors.inkText },
  stripSmall: { marginTop: 2, fontSize: 13, lineHeight: 18, color: colors.inkMuted },
});
