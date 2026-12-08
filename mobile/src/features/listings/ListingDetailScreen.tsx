import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { ADR, trailerLabel } from '@/features/preferences/texts';
import { ErrorNote, Pill } from '@/ui/components';
import { ClockIcon, TruckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { ListingStatus, ListingView, StopView } from './api';
import { clock, dateTime, dayLabel, km, money, windowText } from './format';
import { Card, Divider, FormLayout, Row, RouteTimeline, SectionTitle, TopBar } from './ListingUi';
import { cargoLabel } from './listingModel';
import { LISTING_STATUS } from './ShipperListings';
import { useMyListings } from './useListings';

/** Sunucudaki kuralla aynı ortalama hız (km/sa). */
const AVERAGE_SPEED = 70;

/** İşverenin kendi ilanının ayrıntısı (tasarım: pano 29). Veri "İlanlarım" listesinden gelir. */
export function ListingDetailScreen({ id }: { id: string }) {
  const router = useRouter();
  const mine = useMyListings(true);
  const listing = mine.data?.find((l) => l.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <FormLayout>
      <TopBar title="İlan detayı" backLabel="İlanlarıma dön" onBack={back} />
      {mine.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {!mine.isPending && !listing ? (
        <View style={styles.loading}>
          <ErrorNote>{mine.error instanceof ApiError ? mine.error.message : 'Bu ilan bulunamadı.'}</ErrorNote>
        </View>
      ) : null}
      {listing ? <Detail listing={listing} /> : null}
    </FormLayout>
  );
}

function startText(stop: StopView): string {
  const from = new Date(stop.from);
  const { dow, day, month } = dayLabel(from);
  return `${dow} ${day} ${month} ${clock(from)}`;
}

function banner(listing: ListingView): { title: string; text: string } {
  const texts: Record<ListingStatus, { title: string; text: string }> = {
    published: { title: 'Uygun şoförler ilanını görüyor', text: `Yükleme ${startText(listing.pickup)}’de başlıyor.` },
    matched: { title: 'Bir şoförle eşleşti', text: `Yükleme ${startText(listing.pickup)}’de başlıyor.` },
    cancelled: { title: 'İlan iptal edildi', text: 'Yük pazarında görünmüyor.' },
    expired: { title: 'Yükleme zamanı geçti', text: 'İlan artık yük pazarında görünmüyor.' },
  };
  return texts[listing.status];
}

function stopSummary(label: string, stop: StopView) {
  return { title: `${stop.province} · ${stop.district}`, address: stop.address, when: `${label}: ${windowText(stop.from, stop.to)}` };
}

function Detail({ listing }: { listing: ListingView }) {
  const info = banner(listing);
  const hours = Math.ceil(listing.distanceKm / AVERAGE_SPEED);
  return (
    <View style={styles.body}>
      <View style={styles.hero}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            {listing.pickup.province} → {listing.delivery.province}
          </Text>
          <Pill {...LISTING_STATUS[listing.status]} />
        </View>
        <Text style={styles.muted}>
          Yayınlandı {dateTime(listing.createdAt)} · ≈ {km(listing.distanceKm)}
        </Text>
      </View>

      <View style={styles.banner}>
        <ClockIcon size={22} color={colors.info} />
        <View style={styles.flex}>
          <Text style={styles.bannerTitle}>{info.title}</Text>
          <Text style={styles.bannerText}>{info.text}</Text>
        </View>
      </View>

      <Card>
        <SectionTitle>GÜZERGAH VE ZAMAN</SectionTitle>
        <RouteTimeline
          pickup={stopSummary('Yükleme', listing.pickup)}
          delivery={stopSummary('Teslim', listing.delivery)}
          middle={`≈ ${km(listing.distanceKm)} · yaklaşık ${hours} saat yol`}
        />
      </Card>

      <Card>
        <SectionTitle>YÜK</SectionTitle>
        <CargoRows listing={listing} />
      </Card>

      <Card>
        <SectionTitle>ÜCRET</SectionTitle>
        <Row label="Navlun" value={money(listing.freight)} />
        <Row label={`Platform payı (%${Math.round((listing.platformFee / listing.freight) * 100)})`} value={`−${money(listing.platformFee)}`} />
        <Divider />
        <Row label="Şoföre geçecek" value={money(listing.driverPayout)} strong tone="success" />
      </Card>

      {listing.status === 'published' ? <Requests /> : null}
    </View>
  );
}

function CargoRows({ listing }: { listing: ListingView }) {
  const adr = ADR.find((a) => a.type === listing.adrClass);
  return (
    <>
      <Row label="Yük türü" value={cargoLabel(listing.cargoType)} />
      <Row label="Ağırlık" value={`${String(listing.weightTons).replace('.', ',')} ton`} />
      <Row label="Palet" value={listing.palletCount ? `${listing.palletCount} palet` : '—'} />
      <Row label="Dorse" value={trailerLabel(listing.requiredTrailer)} />
      <Row label="ADR" value={adr ? `Sınıf ${adr.number} · ${adr.label}` : 'Gerekmiyor'} />
    </>
  );
}

function Requests() {
  return (
    <View style={styles.requests}>
      <SectionTitle>TALEPLER</SectionTitle>
      <View style={styles.empty}>
        <TruckIcon size={28} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>Henüz talep yok</Text>
        <Text style={styles.emptyText}>Bir şoför bu yükü almak istediğinde talebi burada göreceksin.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 32 },
  body: { marginTop: 20, gap: 12 },
  hero: { gap: 6, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 28, fontWeight: '700', lineHeight: 32, color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(108,182,240,0.3)',
    backgroundColor: 'rgba(108,182,240,0.10)',
  },
  bannerTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  bannerText: { fontSize: 13, color: colors.textSecondary },
  requests: { marginTop: 10, gap: 8 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
