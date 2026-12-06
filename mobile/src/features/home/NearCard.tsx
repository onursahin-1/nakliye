import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { money } from '@/features/listings/format';
import { cargoLabel } from '@/features/listings/listingModel';
import type { MarketListing } from '@/features/market/api';
import { RouteThumb } from '@/features/market/RouteThumb';
import { closeText } from '@/features/market/searchModel';
import { colors, radius, shadow } from '@/ui/theme';

import { whenText } from './homeModel';

/** Ana ekrandaki "Sana yakın" listesinin kartı: küçük harita, güzergah, yük, uzaklık ve tutar. */
export function NearCard({ listing, onPress, now }: { listing: MarketListing; onPress: () => void; now: Date }) {
  const route = `${listing.pickup.province} → ${listing.delivery.province}`;
  return (
    <Pressable
      testID={`near-${listing.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${route}, ${listing.pickup.district} → ${listing.delivery.district}, ${money(listing.driverPayout)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <RouteThumb from={listing.pickup} to={listing.delivery} />
      <View style={styles.body}>
        <Text style={styles.route} numberOfLines={1}>
          {route}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {cargoLabel(listing.cargoType)} · {String(listing.weightTons).replace('.', ',')} t · {whenText(listing.pickup.from, now)}
        </Text>
        <View style={styles.foot}>
          <Text style={styles.near}>{closeText(listing.distanceToPickupKm)}</Text>
          <Text style={styles.price} numberOfLines={1}>
            {money(listing.driverPayout)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 96, flexDirection: 'row', gap: 14, padding: 10, borderRadius: radius.sheet, backgroundColor: colors.surface, ...shadow },
  pressed: { opacity: 0.8 },
  body: { flex: 1, paddingVertical: 4, paddingRight: 6, gap: 6, justifyContent: 'center' },
  route: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  meta: { fontSize: 14, color: colors.textMuted },
  foot: { marginTop: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  near: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.accentSoft,
    color: colors.link,
    fontSize: 13,
    fontWeight: '700',
  },
  price: { flexShrink: 1, fontSize: 19, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
});
