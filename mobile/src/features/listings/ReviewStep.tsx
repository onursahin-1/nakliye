import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ADR, trailerLabel } from '@/features/preferences/texts';
import { colors } from '@/ui/theme';

import type { District, QuoteView } from './api';
import { money, routeText } from './format';
import { Card, Divider, Row, RouteTimeline, SectionTitle } from './ListingUi';
import { cargoLabel, parseMoney, parseNumber, split, type ListingDraft, type StopDraft } from './listingModel';
import { windowLine } from './scheduleModel';
import { Tappable } from '@/ui/Tappable';

type Props = {
  draft: ListingDraft;
  quote: QuoteView | undefined;
  pickup: District | null;
  delivery: District | null;
  now: Date;
  onEdit: (step: number) => void;
};

function stopSummary(label: string, stop: StopDraft, district: District | null, now: Date) {
  return {
    title: district ? `${district.provinceName} · ${district.name}` : '',
    address: stop.address.trim(),
    when: `${label}: ${windowLine(now, stop)}`,
  };
}

/** Adım 5: özet; her bölüm kendi adımına döner (tasarım: pano 28). */
export function ReviewStep({ draft, quote, pickup, delivery, now, onEdit }: Props) {
  return (
    <View style={styles.root}>
      <Card>
        <SectionTitle action="Düzenle" actionLabel="Güzergah düzenle" onAction={() => onEdit(0)}>
          GÜZERGAH VE ZAMAN
        </SectionTitle>
        <RouteTimeline
          pickup={stopSummary('Yükleme', draft.pickup, pickup, now)}
          delivery={stopSummary('Teslim', draft.delivery, delivery, now)}
          middle={quote ? routeText(quote) : 'Mesafe hesaplanıyor…'}
        />
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Saatleri düzenle" onPress={() => onEdit(1)} hitSlop={8} style={styles.link}>
          <Text style={styles.linkText}>Saatleri düzenle</Text>
        </Tappable>
      </Card>

      <Card>
        <SectionTitle action="Düzenle" actionLabel="Yük düzenle" onAction={() => onEdit(2)}>
          YÜK
        </SectionTitle>
        <CargoRows draft={draft} />
      </Card>

      <Card>
        <SectionTitle action="Düzenle" actionLabel="Ücret düzenle" onAction={() => onEdit(3)}>
          ÜCRET
        </SectionTitle>
        <FeeRows freight={parseMoney(draft.freight) ?? 0} rate={quote?.platformFeeRate ?? 0} />
      </Card>
    </View>
  );
}

export function CargoRows({ draft }: { draft: ListingDraft }) {
  const adr = draft.adr ? ADR.find((a) => a.type === draft.adrClass) : null;
  return (
    <>
      <Row label="Yük türü" value={draft.cargo ? cargoLabel(draft.cargo) : '—'} />
      <Row label="Ağırlık" value={`${String(parseNumber(draft.weight) ?? '').replace('.', ',')} ton`} />
      <Row label="Palet" value={draft.pallets ? `${draft.pallets} palet` : '—'} />
      <Row label="Dorse" value={draft.trailer ? trailerLabel(draft.trailer) : '—'} />
      <Row label="ADR" value={adr ? `Sınıf ${adr.number} · ${adr.label}` : 'Gerekmiyor'} />
    </>
  );
}

export function FeeRows({ freight, rate }: { freight: number; rate: number }) {
  const { fee, payout } = split(freight, rate);
  return (
    <>
      <Row label="Navlun" value={money(freight)} />
      <Row label={`Platform payı (%${Math.round(rate * 100)})`} value={`−${money(fee)}`} />
      <Divider />
      <Row label="Şoföre geçecek" value={money(payout)} strong tone="success" />
    </>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 20, gap: 12 },
  link: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '600', color: colors.link },
});
