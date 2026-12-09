import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { trailerLabel } from '@/features/preferences/texts';
import { colors, radius } from '@/ui/theme';

import type { QuoteView } from './api';
import { money } from './format';
import { Divider, Row } from './ListingUi';
import { freightText, parseMoney, split, suggestedFreight, verdict, type ListingDraft, type PriceVerdict } from './listingModel';
import { Tappable } from '@/ui/Tappable';

type Props = {
  draft: ListingDraft;
  quote: QuoteView | undefined;
  onChange: (update: (draft: ListingDraft) => ListingDraft) => void;
};

const VERDICT: Record<PriceVerdict, { label: string; color: string }> = {
  below: { label: 'Aralığın altında', color: colors.link },
  inRange: { label: 'Aralıkta', color: colors.success },
  above: { label: 'Aralığın üstünde', color: colors.info },
};

type Price = NonNullable<QuoteView['price']>;

/** Adım 4: navlun, önerilen aralık, platform payı ve şoföre geçecek tutar (tasarım: pano 27). */
function readFreight(draft: ListingDraft, quote: QuoteView | undefined) {
  const freight = parseMoney(draft.freight);
  const price = quote?.price ?? null;
  return {
    freight,
    price,
    verdict: freight && price ? verdict(freight, price) : null,
    perKm: freight && quote ? freight / quote.roadKm : null,
  };
}

export function FreightStep({ draft, quote, onChange }: Props) {
  const { freight, price, verdict: v, perKm } = readFreight(draft, quote);
  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <AmountInput draft={draft} warn={v === 'below'} perKm={perKm} onChange={onChange} />
        {price ? <PriceBar freight={freight} price={price} verdict={v} /> : null}
        {v === 'below' ? (
          <Text testID="below-warning" style={styles.warn}>
            Teklifin önerilen aralığın altında; şoförler ilgilenmeyebilir. Yine de yayınlayabilirsin.
          </Text>
        ) : null}
        {price ? <Suggest draft={draft} price={price} onChange={onChange} /> : null}
      </View>
      {freight && quote ? <SplitCard freight={freight} rate={quote.platformFeeRate} /> : null}
    </View>
  );
}

function AmountInput({ draft, warn, perKm, onChange }: { draft: ListingDraft; warn: boolean; perKm: number | null; onChange: Props['onChange'] }) {
  return (
    <View style={styles.amount}>
      <Text style={styles.amountLabel}>Navlun teklifin</Text>
      <View style={[styles.amountLine, warn && styles.amountLineWarn]}>
        <Text style={styles.currency}>₺</Text>
        <TextInput
          accessibilityLabel="Navlun (TL)"
          value={draft.freight}
          onChangeText={(text) => onChange((d) => ({ ...d, freight: freightText(text) }))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.disabledStrong}
          maxLength={9}
          style={styles.amountInput}
        />
      </View>
      <Text style={styles.muted}>{perKm ? `${money(Math.round(perKm))} / km` : 'Tutarı TL olarak yaz'}</Text>
    </View>
  );
}

function PriceBar({ freight, price, verdict: v }: { freight: number | null; price: Price; verdict: PriceVerdict | null }) {
  // Çubuk: aralığın yarısı kadar pay her iki yanda; işaret kenarlara sıkıştırılır.
  const span = price.high - price.low;
  const min = price.low - span / 2;
  const position = freight ? Math.min(98, Math.max(2, ((freight - min) / (span * 2)) * 100)) : null;
  return (
    <View style={styles.bar}>
      <View style={styles.track}>
        <View style={styles.rail} />
        <View style={styles.range} />
        {position !== null ? <View style={[styles.marker, { left: `${position}%` }]} /> : null}
      </View>
      <View style={styles.barLabels}>
        <Text style={styles.muted}>
          Önerilen{' '}
          <Text style={styles.strong}>
            {money(price.low)} – {money(price.high)}
          </Text>
        </Text>
        {v ? <Text style={[styles.verdict, { color: VERDICT[v].color }]}>{VERDICT[v].label}</Text> : null}
      </View>
    </View>
  );
}

function Suggest({ draft, price, onChange }: { draft: ListingDraft; price: Price; onChange: Props['onChange'] }) {
  const suggested = suggestedFreight(price);
  const trailer = draft.trailer ? trailerLabel(draft.trailer) : 'Dorse';
  return (
    <View style={styles.suggest}>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel="Önerilen fiyatı kullan"
        onPress={() => onChange((d) => ({ ...d, freight: freightText(String(suggested)) }))}
        style={styles.suggestButton}>
        <Text style={styles.suggestText}>
          Önerilen fiyatı kullan <Text style={styles.suggestValue}>{money(suggested)}</Text>
        </Text>
      </Tappable>
      <Text style={styles.small}>
        {trailer} için km başı {money(price.ratePerKm)}
        {draft.adr ? ' + ADR eki' : ''}, ±%15
      </Text>
    </View>
  );
}

export function SplitCard({ freight, rate }: { freight: number; rate: number }) {
  const { fee, payout } = split(freight, rate);
  return (
    <View style={styles.card}>
      <Row label="Navlun" value={money(freight)} />
      <Row label={`Platform payı (%${Math.round(rate * 100)})`} value={`−${money(fee)}`} />
      <Divider />
      <Row label="Şoföre geçecek" value={money(payout)} strong tone="success" />
      <Text style={styles.note}>Ücret bir şoförle eşleşince emanete alınır, teslimi onayladığında şoföre aktarılır.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 20, gap: 12 },
  card: { padding: 16, gap: 12, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  amount: { alignItems: 'center', gap: 4 },
  amountLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  amountLine: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingBottom: 4,
    borderBottomWidth: 2,
    borderBottomColor: colors.inputBorder,
  },
  amountLineWarn: { borderBottomColor: colors.accent },
  currency: { fontSize: 30, fontWeight: '600', color: colors.textMuted },
  amountInput: { minWidth: 120, maxWidth: '80%', paddingVertical: 4, textAlign: 'center', fontSize: 44, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  strong: { color: colors.textSecondary, fontWeight: '600' },
  small: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  bar: { gap: 8 },
  track: { height: 22 },
  rail: { position: 'absolute', left: 0, right: 0, top: 7, height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised },
  range: { position: 'absolute', left: '25%', width: '50%', top: 7, height: 8, borderRadius: 4, backgroundColor: colors.successBorder },
  marker: { position: 'absolute', top: 0, width: 4, height: 22, marginLeft: -2, borderRadius: 2, backgroundColor: colors.accent },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  verdict: { fontSize: 13, fontWeight: '600' },
  warn: { padding: 12, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.accentSoft, color: colors.text, fontSize: 14, lineHeight: 20 },
  suggest: { gap: 6 },
  suggestButton: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestText: { fontSize: 15, color: colors.text },
  suggestValue: { fontWeight: '700', color: colors.link },
  note: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
