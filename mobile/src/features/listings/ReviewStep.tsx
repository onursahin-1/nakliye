import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ADR, trailerLabel } from '@/features/preferences/texts';
import { colors, radius } from '@/ui/theme';

import type { District, QuoteView } from './api';
import { km, money, windowText } from './format';
import { cargoLabel, parseMoney, parseNumber, split, toIso, type ListingDraft, type StopDraft } from './listingModel';

type Props = {
  draft: ListingDraft;
  quote: QuoteView | undefined;
  pickup: District | null;
  delivery: District | null;
  now: Date;
  onEdit: (step: number) => void;
};

type Row = { mark: string; label: string; value: string; sub: string; step: number | null; tone: 'a' | 'b' | 'plain' | 'money' };

function stopRow(mark: string, label: string, stop: StopDraft, district: District | null, now: Date, step: number, tone: Row['tone']): Row {
  return {
    mark,
    label,
    value: district ? `${district.provinceName} · ${district.name}` : '',
    sub: `${stop.address.trim()} · ${windowText(toIso(now, stop.day, stop.from), toIso(now, stop.day, stop.to))}`,
    step,
    tone,
  };
}

function cargoRow(draft: ListingDraft): Row {
  const adr = draft.adr ? ADR.find((a) => a.type === draft.adrClass) : null;
  const pallets = draft.pallets ? ` · ${draft.pallets} palet` : '';
  const cargo = draft.cargo ? cargoLabel(draft.cargo) : '';
  const trailer = draft.trailer ? trailerLabel(draft.trailer) : '';
  return {
    mark: 'Y',
    label: 'Yük',
    value: `${cargo} · ${parseNumber(draft.weight) ?? ''} t${pallets}`,
    sub: `${trailer} · ${adr ? `ADR sınıf ${adr.number} (${adr.label})` : 'ADR gerekmiyor'}`,
    step: 1,
    tone: 'plain',
  };
}

function distanceRow(quote: QuoteView | undefined): Row {
  return quote
    ? { mark: 'km', label: 'Mesafe', value: `Yaklaşık ${km(quote.roadKm)}`, sub: `Kuş uçuşu ${km(quote.straightKm)} × 1,25`, step: null, tone: 'plain' }
    : { mark: 'km', label: 'Mesafe', value: '…', sub: '', step: null, tone: 'plain' };
}

function freightRow(draft: ListingDraft, quote: QuoteView | undefined): Row {
  const freight = parseMoney(draft.freight) ?? 0;
  const rate = quote?.platformFeeRate ?? 0;
  const { fee, payout } = split(freight, rate);
  return {
    mark: '₺',
    label: 'Navlun',
    value: `${money(freight)} · şoföre ${money(payout)}`,
    sub: `Platform payı %${Math.round(rate * 100)} (${money(fee)})`,
    step: 2,
    tone: 'money',
  };
}

function rows({ draft, quote, pickup, delivery, now }: Omit<Props, 'onEdit'>): Row[] {
  return [
    stopRow('A', 'Yükleme', draft.pickup, pickup, now, 0, 'a'),
    stopRow('B', 'Teslim', draft.delivery, delivery, now, 0, 'b'),
    cargoRow(draft),
    distanceRow(quote),
    freightRow(draft, quote),
  ];
}

const TONES = {
  a: { color: colors.accent, background: colors.accentSoft },
  b: { color: colors.shipper, background: colors.shipperSoft },
  plain: { color: colors.textSecondary, background: colors.surfaceRaised },
  money: { color: colors.success, background: colors.successSoft },
};

/** Adım 4: özet ve düzenleme (pano 22). */
export function ReviewStep(props: Props) {
  return (
    <View style={styles.card}>
      {rows(props).map((row, index) => (
        <View key={row.label} style={[styles.row, index > 0 && styles.divider]}>
          <Text style={[styles.mark, TONES[row.tone]]}>{row.mark}</Text>
          <View style={styles.body}>
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.value}>{row.value}</Text>
            <Text style={styles.sub}>{row.sub}</Text>
          </View>
          {row.step !== null ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${row.label} düzenle`} onPress={() => props.onEdit(row.step!)} hitSlop={8}>
              <Text style={styles.edit}>Düzenle</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 20, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  divider: { borderTopWidth: 1, borderTopColor: '#2A2E36' },
  mark: { width: 36, height: 36, borderRadius: 10, overflow: 'hidden', textAlign: 'center', lineHeight: 36, fontSize: 13, fontWeight: '700' },
  body: { flex: 1, gap: 1 },
  label: { fontSize: 12, color: colors.textMuted },
  value: { fontSize: 15, fontWeight: '600', color: colors.text },
  sub: { fontSize: 13, color: colors.textSecondary },
  edit: { fontSize: 14, fontWeight: '600', color: colors.link },
});
