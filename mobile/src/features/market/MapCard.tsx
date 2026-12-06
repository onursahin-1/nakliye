import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { whenText } from '@/features/home/homeModel';
import { km, money } from '@/features/listings/format';
import { cargoLabel } from '@/features/listings/listingModel';
import { averageText } from '@/features/ratings/ratingModel';
import { ArrowRightIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import type { MarketListing } from './api';
import { closeText } from './searchModel';

type Props = { listing: MarketListing; position: string; now: Date; onPress: () => void };

/** Harita görünümünde seçili ilanın sarı kartı: uzaklık, güzergah, yükleme–teslim zamanı, tutar ve işveren. */
export function MapCard({ listing, position, now, onPress }: Props) {
  const route = `${listing.pickup.province} → ${listing.delivery.province}`;
  return (
    <Pressable
      testID={`market-${listing.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${route}, ${listing.pickup.district} → ${listing.delivery.district}, ${money(listing.driverPayout)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.top}>
        <Text style={styles.near}>{closeText(listing.distanceToPickupKm)}</Text>
        <Text style={styles.position}>{position}</Text>
      </View>
      <Text style={styles.route} numberOfLines={1} adjustsFontSizeToFit>
        {route}
      </Text>
      <Text style={styles.meta} numberOfLines={1}>
        {km(listing.distanceKm)} · {cargoLabel(listing.cargoType)} · {String(listing.weightTons).replace('.', ',')} t
      </Text>
      <View style={styles.times}>
        <Text style={styles.time}>{whenText(listing.pickup.from, now)}</Text>
        <View style={styles.dot} />
        <View style={styles.dash} />
        <View style={styles.square} />
        <Text style={styles.time}>{whenText(listing.delivery.to, now)}</Text>
      </View>
      <View style={styles.foot}>
        <View style={styles.flex}>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>
            {money(listing.driverPayout)}
          </Text>
          <Text style={styles.company} numberOfLines={1}>
            {listing.companyName} · {averageText(listing.shipperRating, listing.shipperRatingCount)}
          </Text>
        </View>
        <View style={styles.go}>
          <ArrowRightIcon size={22} color={colors.accent} />
        </View>
      </View>
    </Pressable>
  );
}

/** Sıradaki ilanın kartın yanında görünen ucu; dokununca o ilan seçilir. */
export function MapPeek({ listing, onPress }: { listing: MarketListing; onPress: () => void }) {
  return (
    <Pressable
      testID={`peek-${listing.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Sıradaki ilan: ${listing.pickup.province} → ${listing.delivery.province}`}
      onPress={onPress}
      style={styles.peek}>
      <Text style={styles.peekNear} numberOfLines={1} ellipsizeMode="clip">
        {closeText(listing.distanceToPickupKm)}
      </Text>
      <Text style={styles.peekRoute} numberOfLines={1} ellipsizeMode="clip">
        {listing.pickup.district}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 6, borderRadius: radius.sheet + 4, backgroundColor: colors.accent, ...shadow, shadowOpacity: 0.3 },
  pressed: { opacity: 0.9 },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  near: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.ink, color: colors.accent, fontSize: 13, fontWeight: '800' },
  position: { fontSize: 14, fontWeight: '700', color: colors.accentText },
  route: { marginTop: 4, fontSize: 28, fontWeight: '800', letterSpacing: -0.8, color: colors.accentText },
  meta: { fontSize: 14, color: colors.accentText },
  times: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentText },
  dash: { flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accentText },
  square: { width: 8, height: 8, backgroundColor: colors.accentText },
  foot: { marginTop: 6, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  price: { fontSize: 32, fontWeight: '800', letterSpacing: -1, color: colors.accentText },
  company: { fontSize: 13, color: colors.accentText },
  go: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  peek: {
    flex: 1,
    minHeight: 44,
    overflow: 'hidden',
    padding: 16,
    gap: 8,
    borderTopLeftRadius: radius.sheet + 4,
    borderBottomLeftRadius: radius.sheet + 4,
    borderWidth: 1,
    borderRightWidth: 0,
    borderColor: '#3A3D44',
    backgroundColor: '#26282D',
  },
  peekNear: { alignSelf: 'flex-start', width: 160, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', backgroundColor: '#3A3D44', color: colors.accent, fontSize: 12, fontWeight: '800' },
  peekRoute: { width: 200, fontSize: 22, fontWeight: '800', color: colors.inkText },
});
