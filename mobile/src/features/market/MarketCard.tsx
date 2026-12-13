import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { cityCode, whenText } from '@/features/home/homeModel';
import { km, money } from '@/features/listings/format';
import { cargoLabel } from '@/features/listings/listingModel';
import { trailerLabel } from '@/features/preferences/texts';
import { averageText } from '@/features/ratings/ratingModel';
import { TicketCard } from '@/ui/TicketCard';
import { colors, radius } from '@/ui/theme';

import type { MarketListing } from './api';
import { closeText, unmetText } from './searchModel';

/** Son 24 saatte yayınlanan ilan "YENİ" rozetiyle gösterilir. */
const NEW_MS = 24 * 60 * 60 * 1000;

type Props = { listing: MarketListing; onPress: () => void; highlight?: boolean; now?: Date };

/** Yük pazarında bir ilan, bilet biçiminde: kodlar, uzaklık, yükleme zamanı, yük ve koçanda şoföre geçecek tutar. */
export function MarketCard({ listing, onPress, highlight = false, now = new Date() }: Props) {
  const route = `${listing.pickup.province} → ${listing.delivery.province}`;
  const fresh = now.getTime() - new Date(listing.createdAt).getTime() < NEW_MS;
  return (
    <TicketCard
      testID={`market-${listing.id}`}
      accessibilityLabel={`${route}, ${listing.pickup.district} → ${listing.delivery.district}, ${money(listing.driverPayout)}`}
      onPress={onPress}
      tone={highlight ? 'highlight' : 'plain'}
      dimmed={!listing.fits}
      note={closeText(listing.distanceToPickupKm)}
      badge={fresh ? 'YENİ' : undefined}
      when={whenText(listing.pickup.from, now)}
      from={{ code: cityCode(listing.pickup.province), place: listing.pickup.district }}
      to={{ code: cityCode(listing.delivery.province), place: listing.delivery.district }}
      middle={km(listing.distanceKm)}
      line={`${cargoLabel(listing.cargoType)} · ${String(listing.weightTons).replace('.', ',')} t · ${trailerLabel(listing.requiredTrailer)}`}
      stub={{ kicker: 'ŞOFÖRE', amount: money(Math.round(listing.driverPayout)), sub: `${money(Math.round(listing.payoutPerKm))}/km` }}>
      {!listing.fits ? <Text style={styles.reason}>{unmetText(listing)}</Text> : null}
      <View style={styles.foot}>
        <Text style={styles.footText} numberOfLines={1}>
          {listing.companyName}
        </Text>
        <Text style={[styles.footText, listing.shipperRatingCount > 0 && styles.rated]}>{averageText(listing.shipperRating, listing.shipperRatingCount)}</Text>
      </View>
    </TicketCard>
  );
}

const styles = StyleSheet.create({
  reason: { padding: 8, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.dangerSoft, color: colors.dangerText, fontSize: 13 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  footText: { flexShrink: 1, fontSize: 12, color: colors.textMuted },
  rated: { color: colors.link, fontWeight: '700' },
});
