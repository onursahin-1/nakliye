import { StyleSheet, Text, TextInput, View } from 'react-native';

import { trailerLabel } from '@/features/preferences/texts';
import { colors, radius } from '@/ui/theme';

import type { District, QuoteView } from './api';
import { km, money } from './format';
import { Card, SectionLabel } from './ListingUi';
import { cargoLabel, cleanNumber, parseMoney, parseNumber, split, verdict, type ListingDraft, type PriceVerdict } from './listingModel';

type Props = {
  draft: ListingDraft;
  quote: QuoteView | undefined;
  pickup: District | null;
  delivery: District | null;
  onChange: (update: (draft: ListingDraft) => ListingDraft) => void;
};

const VERDICT: Record<PriceVerdict, { label: string; color: string }> = {
  below: { label: 'Aralığın altında', color: colors.link },
  inRange: { label: 'Aralıkta', color: colors.success },
  above: { label: 'Aralığın üstünde', color: colors.info },
};

/** Adım 3: navlun, önerilen aralık, platform payı ve şoföre geçecek tutar (pano 21). */
export function FreightStep({ draft, quote, pickup, delivery, onChange }: Props) {
  const freight = parseMoney(draft.freight);
  return (
    <View>
      <RouteHeader draft={draft} quote={quote} pickup={pickup} delivery={delivery} />
      <SectionLabel>NAVLUN TEKLİFİN</SectionLabel>
      <FreightCard draft={draft} quote={quote} freight={freight} onChange={onChange} />
      {freight && quote ? <SplitCard freight={freight} rate={quote.platformFeeRate} /> : null}
    </View>
  );
}

function summaryText(draft: ListingDraft): string {
  const cargo = draft.cargo ? cargoLabel(draft.cargo) : '';
  const trailer = draft.trailer ? trailerLabel(draft.trailer) : '';
  return `${cargo} · ${parseNumber(draft.weight) ?? ''} t · ${trailer}`;
}

function RouteHeader({ draft, quote, pickup, delivery }: Omit<Props, 'onChange'>) {
  return (
    <View>
      <View style={styles.route}>
        <Text style={styles.routeText} numberOfLines={1}>
          {pickup?.provinceName}, {pickup?.name} → {delivery?.provinceName}, {delivery?.name}
        </Text>
        {quote ? <Text style={styles.muted}>~{km(quote.roadKm)}</Text> : null}
      </View>
      <Text style={styles.muted}>{summaryText(draft)}</Text>
    </View>
  );
}

type CardProps = { draft: ListingDraft; quote: QuoteView | undefined; freight: number | null; onChange: Props['onChange'] };

function FreightCard({ draft, quote, freight, onChange }: CardProps) {
  const price = quote?.price ?? null;
  const v = freight && price ? verdict(freight, price) : null;
  return (
    <Card>
      <FreightInput draft={draft} quote={quote} freight={freight} warn={v === 'below'} onChange={onChange} />
      {price ? <PriceBar freight={freight} price={price} verdict={v} /> : null}
      {v === 'below' ? (
        <Text testID="below-warning" style={styles.warn}>
          Teklifin önerilen aralığın altında; şoförler ilgilenmeyebilir. Yine de yayınlayabilirsin.
        </Text>
      ) : null}
      {price ? <PriceNote draft={draft} ratePerKm={price.ratePerKm} /> : null}
    </Card>
  );
}

function FreightInput({ draft, quote, freight, warn, onChange }: CardProps & { warn: boolean }) {
  const price = quote?.price ?? null;
  return (
      <View style={styles.inputRow}>
        <View style={[styles.inputBox, warn && styles.inputWarn]}>
          <Text style={styles.currency}>₺</Text>
          <TextInput
            accessibilityLabel="Navlun (TL)"
            value={draft.freight}
            onChangeText={(text) => onChange((d) => ({ ...d, freight: cleanNumber(text) }))}
            keyboardType="decimal-pad"
            placeholder={price ? String(Math.round((price.low + price.high) / 2)) : '0'}
            placeholderTextColor={colors.disabledStrong}
            maxLength={10}
            style={styles.input}
          />
        </View>
        {freight && quote ? <Text style={styles.perKm}>{money(Math.round(freight / quote.roadKm))} / km</Text> : null}
      </View>
  );
}

function PriceNote({ draft, ratePerKm }: { draft: ListingDraft; ratePerKm: number }) {
  const trailer = draft.trailer ? trailerLabel(draft.trailer).toLocaleLowerCase('tr-TR') : '';
  return (
    <Text style={styles.small}>
      Öneri: {trailer} için km başı {money(ratePerKm)}
      {draft.adr ? ' + ADR eki' : ''}, ±%15.
    </Text>
  );
}

function PriceBar({ freight, price, verdict: v }: { freight: number | null; price: { low: number; high: number }; verdict: PriceVerdict | null }) {
  // Çubuk: aralığın yarısı kadar pay her iki yanda; işaret sınırlara sıkıştırılır.
  const span = price.high - price.low;
  const min = price.low - span / 2;
  const position = freight ? Math.min(98, Math.max(2, ((freight - min) / (span * 2)) * 100)) : null;
  return (
    <View style={styles.bar}>
      <View style={styles.track}>
        <View style={styles.range} />
        {position !== null ? <View style={[styles.marker, { left: `${position}%` }]} /> : null}
      </View>
      <View style={styles.barLabels}>
        <Text style={styles.small}>
          Önerilen: {money(price.low)} – {money(price.high)}
        </Text>
        {v ? <Text style={[styles.verdict, { color: VERDICT[v].color }]}>{VERDICT[v].label}</Text> : null}
      </View>
    </View>
  );
}

export function SplitCard({ freight, rate }: { freight: number; rate: number }) {
  const { fee, payout } = split(freight, rate);
  return (
    <View style={styles.split}>
      <Card>
        <Line label="Navlun" value={money(freight)} />
        <Line label={`Platform payı (%${Math.round(rate * 100)})`} value={`−${money(fee)}`} />
        <View style={styles.divider} />
        <Line label="Şoföre geçecek" value={money(payout)} strong />
        <Text style={styles.note}>Ücret bir şoförle eşleşince emanete alınır, teslimi onayladığında şoföre aktarılır.</Text>
      </Card>
    </View>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.payout]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  route: { marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { marginTop: 4, fontSize: 13, color: colors.textMuted },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inputBox: {
    flex: 1,
    minWidth: 0,
    height: 60,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 6,
  },
  inputWarn: { borderColor: colors.accent },
  currency: { fontSize: 22, color: colors.textMuted },
  input: { flex: 1, minWidth: 0, width: '100%', fontSize: 30, fontWeight: '700', color: colors.text },
  perKm: { fontSize: 15, color: colors.textSecondary },
  bar: { gap: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.border },
  range: { position: 'absolute', left: '25%', width: '50%', top: 0, bottom: 0, borderRadius: 4, backgroundColor: 'rgba(92,201,138,0.45)' },
  marker: { position: 'absolute', top: -5, width: 4, height: 18, marginLeft: -2, borderRadius: 2, backgroundColor: colors.accent },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  verdict: { fontSize: 13, fontWeight: '600' },
  warn: { padding: 12, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.accentSoft, color: colors.text, fontSize: 14, lineHeight: 20 },
  small: { fontSize: 12, color: colors.textMuted },
  split: { marginTop: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineLabel: { fontSize: 15, color: colors.textSecondary },
  lineValue: { fontSize: 15, fontWeight: '600', color: colors.text },
  strong: { color: colors.text, fontWeight: '600' },
  payout: { color: colors.success, fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.border },
  note: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
