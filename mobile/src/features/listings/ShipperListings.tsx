import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import type { UserInfo } from '@/features/auth/api';
import { trailerLabel } from '@/features/preferences/texts';
import { ErrorNote, Pill, PrimaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { ListingStatus, ListingView } from './api';
import { km, money, windowText } from './format';
import { cargoLabel } from './listingModel';
import { useMyListings } from './useListings';

export const LISTING_STATUS: Record<ListingStatus, { label: string; color: string; background: string }> = {
  published: { label: 'Yayında', color: colors.success, background: colors.successSoft },
  matched: { label: 'Eşleşti', color: colors.info, background: colors.shipperSoft },
  cancelled: { label: 'İptal edildi', color: colors.textSecondary, background: colors.surfaceRaised },
  expired: { label: 'Süresi doldu', color: colors.textSecondary, background: colors.surfaceRaised },
};

/** İşveren ana ekranı: yeni ilan düğmesi ve ilanlarım (UC-02; tasarım: pano 17). */
export function ShipperListings({ user, onNew, onOpen }: { user: UserInfo; onNew: () => void; onOpen: (id: string) => void }) {
  const active = user.status === 'active';
  const mine = useMyListings(active);

  return (
    <View style={styles.root}>
      <PrimaryButton label="Yeni ilan oluştur" disabled={!active} onPress={onNew} />
      {!active ? <Text style={styles.hint}>Hesabın onaylanınca ilan yayınlayabilirsin.</Text> : null}
      {active ? <MyListings data={mine.data} loading={mine.isPending} error={mine.error} onOpen={onOpen} /> : null}
    </View>
  );
}

function MyListings({ data, loading, error, onOpen }: { data: ListingView[] | undefined; loading: boolean; error: Error | null; onOpen: (id: string) => void }) {
  return (
    <View>
      <View style={styles.sectionRow}>
        <Text style={styles.section}>İLANLARIM</Text>
        {data?.length ? <Text style={styles.count}>{data.length} ilan</Text> : null}
      </View>
      {loading ? <ActivityIndicator color={colors.accent} /> : null}
      {error ? <ErrorNote>{error instanceof ApiError ? error.message : 'İlanlar yüklenemedi.'}</ErrorNote> : null}
      {data && data.length === 0 ? (
        <Text style={styles.empty}>Henüz ilanın yok. İlk ilanını oluşturduğunda burada durumunu ve gelen talepleri görürsün.</Text>
      ) : null}
      <View style={styles.list}>
        {data?.map((listing) => (
          <ListingCard key={listing.id} listing={listing} onPress={() => onOpen(listing.id)} />
        ))}
      </View>
    </View>
  );
}

function ListingCard({ listing, onPress }: { listing: ListingView; onPress: () => void }) {
  return (
    <Pressable
      testID={`listing-${listing.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${listing.pickup.province} → ${listing.delivery.province} ilanını aç`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.cardHead}>
        <Text style={styles.route} numberOfLines={1}>
          {listing.pickup.province} → {listing.delivery.province}
        </Text>
        <Pill {...LISTING_STATUS[listing.status]} />
      </View>
      <Text style={styles.meta}>
        Yükleme {windowText(listing.pickup.from, listing.pickup.to)} · ~{km(listing.distanceKm)}
      </Text>
      <View style={styles.cardHead}>
        <Text style={styles.cargo} numberOfLines={1}>
          {cargoLabel(listing.cargoType)} · {listing.weightTons} t · {trailerLabel(listing.requiredTrailer)}
        </Text>
        <Text style={styles.freight}>{money(listing.freight)}</Text>
      </View>
      {listing.status === 'published' ? <Text style={styles.requests}>Henüz talep yok · uygun şoförler yük pazarında görecek</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 22 },
  hint: { marginTop: 8, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  sectionRow: { marginTop: 26, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between' },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  count: { fontSize: 13, color: colors.textMuted },
  empty: {
    padding: 20,
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inputBorder,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 21,
    color: colors.textMuted,
  },
  list: { gap: 10 },
  card: { padding: 14, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  route: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  cargo: { flex: 1, fontSize: 14, color: colors.textSecondary },
  freight: { fontSize: 15, fontWeight: '700', color: colors.text },
  requests: { fontSize: 13, color: colors.info },
  pressed: { opacity: 0.8 },
});
