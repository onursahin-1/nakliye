import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { ChevronRightIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { District, Pin, Province, QuoteView } from './api';
import { decimal, km, routeText } from './format';
import { listingStyles, Mark } from './ListingUi';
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
};

/** Adım 1: yükleme (A) ve teslim (B) yeri tek kartta, aralarında mesafe (tasarım: pano 23). */
export function RouteStep({ draft, provinces, pickup, delivery, quote, quoteLoading, onChange }: Props) {
  return (
    <View style={styles.card}>
      <StopBlock
        kind="A"
        title="Yükleme yeri"
        stop={draft.pickup}
        district={pickup}
        provinces={provinces}
        onChange={(update) => onChange('pickup', update)}
      />
      <Connector quote={quote} loading={quoteLoading} />
      <StopBlock
        kind="B"
        title="Teslim yeri"
        stop={draft.delivery}
        district={delivery}
        provinces={provinces}
        onChange={(update) => onChange('delivery', update)}
      />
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

  return (
    <View style={styles.block}>
      <View style={styles.rail}>
        <Mark kind={kind} />
        {kind === 'A' ? <View style={styles.dashed} /> : null}
      </View>
      <View style={styles.fields}>
        <Text style={styles.blockTitle}>{title.toLocaleUpperCase('tr-TR')}</Text>
        <Tappable accessibilityRole="button" accessibilityLabel={`${title}: ${place ?? 'İl ya da ilçe seç'}`} onPress={() => setSheet('place')} style={styles.place}>
          <View style={styles.flex}>
            <Text style={styles.placeLabel}>İl / ilçe</Text>
            <Text style={[styles.placeValue, !place && styles.placeholder]} numberOfLines={1}>
              {place ?? 'İl ya da ilçe seç'}
            </Text>
          </View>
          <ChevronRightIcon size={16} color={colors.textMuted} />
        </Tappable>
        <View style={styles.addressBox}>
          <Text style={styles.placeLabel}>Açık adres</Text>
          <TextInput
            accessibilityLabel={`${title} açık adres`}
            value={stop.address}
            onChangeText={(address) => onChange((s) => ({ ...s, address }))}
            placeholder="Sokak, numara, OSB, kapı"
            placeholderTextColor={colors.disabledStrong}
            maxLength={300}
            style={listingStyles.input}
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

function Connector({ quote, loading }: { quote: QuoteView | undefined; loading: boolean }) {
  const text = quote
    ? routeText(quote)
    : loading
      ? 'Mesafe hesaplanıyor…'
      : 'Mesafe iki yer seçilince hesaplanır';
  return (
    <View style={styles.block}>
      <View style={styles.rail}>
        <View style={styles.dashed} />
      </View>
      <View style={styles.connector}>
        <Text testID="route-summary" style={styles.chip}>
          {text}
        </Text>
        {quote ? <Text style={styles.small}>{distanceNote(quote)}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginTop: 20, padding: 16, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  block: { flexDirection: 'row' },
  rail: { width: 32, marginRight: 12, alignItems: 'center' },
  dashed: { flex: 1, width: 0, marginTop: 6, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  fields: { flex: 1, gap: 10 },
  blockTitle: { lineHeight: 32, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textSecondary },
  place: {
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  placeLabel: { fontSize: 12, color: colors.textMuted },
  placeValue: { fontSize: 17, fontWeight: '600', color: colors.text },
  placeholder: { color: colors.disabled, fontWeight: '500' },
  addressBox: { gap: 6 },
  pin: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pinDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.textMuted },
  pinDotOn: { borderColor: colors.success, backgroundColor: colors.success },
  pinText: { flex: 1, fontSize: 14, color: colors.textSecondary },
  link: { fontSize: 14, fontWeight: '600', color: colors.link },
  connector: { flex: 1, paddingTop: 8, paddingBottom: 14, gap: 4, alignItems: 'flex-start' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(47,111,176,0.3)',
    backgroundColor: colors.shipperSoft,
    fontSize: 13,
    color: colors.textSecondary,
  },
  small: { fontSize: 12, color: colors.textMuted },
});
