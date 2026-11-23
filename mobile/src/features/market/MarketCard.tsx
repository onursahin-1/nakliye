import { Pressable, StyleSheet, Text, View } from 'react-native';

import { km, money, windowText } from '@/features/listings/format';
import { cargoLabel } from '@/features/listings/listingModel';
import { trailerLabel } from '@/features/preferences/texts';
import { averageText } from '@/features/ratings/ratingModel';
import { colors, radius } from '@/ui/theme';

import type { MarketListing } from './api';
import { nearText, unmetText } from './searchModel';

/** Yük pazarında bir ilan: güzergah, şoföre geçecek tutar, uzaklık, tarih ve yük (tasarım: pano 31). */
export function MarketCard({ listing, onPress }: { listing: MarketListing; onPress: () => void }) {
  const route = `${listing.pickup.province} → ${listing.delivery.province}`;
  return (
    <Pressable
      testID={`market-${listing.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${route}, ${listing.pickup.district} → ${listing.delivery.district}, ${money(listing.driverPayout)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, !listing.fits && styles.unfit, pressed && styles.pressed]}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.route}>{route}</Text>
          <Text style={styles.districts}>
            {listing.pickup.district} → {listing.delivery.district}
          </Text>
        </View>
        <View style={styles.price}>
          <Text style={styles.net}>{money(listing.driverPayout)}</Text>
          <Text style={styles.perKm}>{money(Math.round(listing.payoutPerKm))} / km</Text>
        </View>
      </View>
      <View style={styles.tags}>
        <Text style={[styles.tag, styles.near]}>{nearText(listing.distanceToPickupKm)}</Text>
        <Text style={styles.tag}>{windowText(listing.pickup.from, listing.pickup.to)}</Text>
        <Text style={styles.tag}>{km(listing.distanceKm)}</Text>
      </View>
      <Text style={styles.cargo}>
        {cargoLabel(listing.cargoType)} · {String(listing.weightTons).replace('.', ',')} t · {trailerLabel(listing.requiredTrailer)}
      </Text>
      {!listing.fits ? <Text style={styles.reason}>{unmetText(listing)}</Text> : null}
      <View style={styles.foot}>
        <Text style={styles.footText} numberOfLines={1}>
          {listing.companyName}
        </Text>
        <Text style={[styles.footText, listing.shipperRatingCount > 0 && styles.rated]}>{averageText(listing.shipperRating, listing.shipperRatingCount)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { padding: 14, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  unfit: { opacity: 0.8 },
  pressed: { opacity: 0.7 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  route: { fontSize: 17, fontWeight: '700', color: colors.text },
  districts: { fontSize: 13, color: colors.textMuted },
  price: { alignItems: 'flex-end' },
  net: { fontSize: 22, fontWeight: '700', color: colors.success },
  perKm: { fontSize: 13, color: colors.textMuted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceRaised, color: colors.text, fontSize: 13 },
  near: { backgroundColor: 'rgba(245,165,36,0.12)', color: colors.link, fontWeight: '600' },
  cargo: { fontSize: 14, color: colors.textSecondary },
  reason: { padding: 8, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.dangerSoft, color: colors.dangerText, fontSize: 13 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#2A2E36' },
  footText: { flexShrink: 1, fontSize: 13, color: colors.textMuted },
  rated: { color: colors.accent, fontWeight: '600' },
});
