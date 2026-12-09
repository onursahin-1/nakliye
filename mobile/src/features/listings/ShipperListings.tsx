import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import type { UserInfo } from '@/features/auth/api';
import { trailerLabel } from '@/features/preferences/texts';
import { cityCode, upper, whenText } from '@/features/home/homeModel';
import { ErrorNote, PrimaryButton } from '@/ui/components';
import { TicketCard } from '@/ui/TicketCard';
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

/** Süren ilanlar (eşleşen, yayında) önce; iptal edilen ve süresi dolan sonda. Grup içinde sunucu sırası korunur. */
export function sortForList(listings: ListingView[] | undefined): ListingView[] {
  const closed = (l: ListingView) => l.status === 'cancelled' || l.status === 'expired';
  return [...(listings ?? [])].sort((a, b) => Number(closed(a)) - Number(closed(b)));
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
        {sortForList(data).map((listing) => (
          <ListingCard key={listing.id} listing={listing} onPress={() => onOpen(listing.id)} />
        ))}
      </View>
    </View>
  );
}

/** Eşleşen ilan koyu bilet (aktif iş), iptal ve süresi dolan soluk, yayındaki düz (tasarım: şoförün talepleriyle aynı bilet). */
function toneOf(status: ListingStatus): 'dark' | 'plain' {
  return status === 'matched' ? 'dark' : 'plain';
}

function ListingCard({ listing, onPress }: { listing: ListingView; onPress: () => void }) {
  const dark = listing.status === 'matched';
  return (
    <TicketCard
      testID={`listing-${listing.id}`}
      accessibilityLabel={`${listing.pickup.province} → ${listing.delivery.province} ilanını aç`}
      onPress={onPress}
      tone={toneOf(listing.status)}
      dimmed={listing.status === 'cancelled' || listing.status === 'expired'}
      note={upper(LISTING_STATUS[listing.status].label)}
      when={whenText(listing.pickup.from)}
      from={{ code: cityCode(listing.pickup.province), place: listing.pickup.district }}
      to={{ code: cityCode(listing.delivery.province), place: listing.delivery.district }}
      middle={km(listing.distanceKm)}
      line={`${cargoLabel(listing.cargoType)} · ${String(listing.weightTons).replace('.', ',')} t · ${trailerLabel(listing.requiredTrailer)}`}
      stub={{ kicker: 'NAVLUN', amount: money(listing.freight) }}>
      <Text style={[styles.window, dark && styles.windowDark]}>Yükleme {windowText(listing.pickup.from, listing.pickup.to)}</Text>
      {listing.status === 'published' ? <Text style={styles.requests}>Henüz talep yok · uygun şoförler yük pazarında görecek</Text> : null}
    </TicketCard>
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
  window: { fontSize: 13, color: colors.textMuted },
  windowDark: { color: colors.inkMuted },
  requests: { fontSize: 13, color: colors.info },
});
