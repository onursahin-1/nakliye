import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { dateTime, km, money, windowText } from '@/features/listings/format';
import { Card, Divider, FormLayout, Row, RouteTimeline, SectionTitle, TopBar, listingStyles } from '@/features/listings/ListingUi';
import { cargoLabel } from '@/features/listings/listingModel';
import { ADR, trailerLabel } from '@/features/preferences/texts';
import { ErrorNote, PrimaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { Coordinates, MarketDetail, MarketListing } from './api';
import { fitLine, nearText } from './searchModel';
import { useMarketDetail } from './useMarket';

type Props = { id: string; origin: Coordinates | null };

/** UC-03 adım 6: şoförün gördüğü ilan detayı (tasarım: pano 34). Talep gönderme UC-04 ile açılacak. */
export function MarketDetailScreen({ id, origin }: Props) {
  const router = useRouter();
  const detail = useMarketDetail(id, origin);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/pazar'));
  const fits = detail.data?.listing.fits ?? false;

  const footer = detail.data ? (
    <View>
      <PrimaryButton label="İşi al" disabled onPress={() => undefined} />
      <Text style={listingStyles.hint}>
        {fits ? 'Talep gönderme bir sonraki sürümde açılacak (UC-04).' : 'Bu ilan aracına ya da tercihlerine uymadığı için talep gönderemezsin.'}
      </Text>
    </View>
  ) : undefined;

  return (
    <FormLayout footer={footer}>
      <TopBar title="İlan" backLabel="Yük pazarına dön" onBack={back} />
      {detail.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {detail.error ? (
        <View style={styles.loading}>
          <ErrorNote>{detail.error instanceof ApiError ? detail.error.message : 'İlan yüklenemedi.'}</ErrorNote>
        </View>
      ) : null}
      {detail.data ? (
        <Body
          data={detail.data}
          origin={origin}
          onOpen={(listing) =>
            router.push({ pathname: '/pazar/[id]', params: { id: listing.id, originLat: String(origin?.latitude ?? ''), originLng: String(origin?.longitude ?? '') } })
          }
        />
      ) : null}
    </FormLayout>
  );
}

function Body({ data, origin, onOpen }: { data: MarketDetail; origin: Coordinates | null; onOpen: (listing: MarketListing) => void }) {
  const listing = data.listing;
  const near = origin ? `${nearText(listing.distanceToPickupKm).replace('Sana', 'Konumuna')} · ` : '';
  return (
    <View style={styles.body}>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.title}>
          {listing.pickup.province} → {listing.delivery.province}
        </Text>
        <Text style={styles.muted}>
          {listing.companyName} · yayınlandı {dateTime(listing.createdAt)}
        </Text>
      </View>

      <View style={styles.payout}>
        <Text style={styles.payoutLabel}>Sana geçecek</Text>
        <Text style={styles.payoutValue}>{money(listing.driverPayout)}</Text>
        <Text style={styles.payoutSub}>
          Navlun {money(listing.freight)} − platform payı %{Math.round(data.platformFeeRate * 100)} · {money(Math.round(listing.payoutPerKm))} / km
        </Text>
      </View>

      <Card>
        <SectionTitle>GÜZERGAH VE ZAMAN</SectionTitle>
        <RouteTimeline
          pickup={{
            title: `${listing.pickup.province} · ${listing.pickup.district}`,
            address: `Yükleme: ${windowText(listing.pickup.from, listing.pickup.to)}`,
            when: `${near}açık adres eşleşince görünür`,
          }}
          delivery={{
            title: `${listing.delivery.province} · ${listing.delivery.district}`,
            address: `Teslim: ${windowText(listing.delivery.from, listing.delivery.to)}`,
            when: '',
          }}
          middle={`≈ ${km(listing.distanceKm)} · yaklaşık ${data.minTransitHours} saat yol`}
        />
      </Card>

      <Card>
        <SectionTitle>YÜK</SectionTitle>
        <CargoRows listing={listing} />
      </Card>

      <FitCard data={data} />

      <Card>
        <SectionTitle>ÜCRET</SectionTitle>
        <Row label="Navlun" value={money(listing.freight)} />
        <Row label={`Platform payı (%${Math.round(data.platformFeeRate * 100)})`} value={`−${money(listing.platformFee)}`} />
        <Divider />
        <Row label="Sana geçecek" value={money(listing.driverPayout)} strong tone="success" />
      </Card>

      <ReturnLoads data={data} onOpen={onOpen} />
    </View>
  );
}

function CargoRows({ listing }: { listing: MarketListing }) {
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

function FitCard({ data }: { data: MarketDetail }) {
  if (!data.driver) {
    return (
      <Card>
        <SectionTitle>SANA UYGUN MU?</SectionTitle>
        <Text style={styles.muted}>Aracını ve yük tercihlerini kaydedince bu ilanın sana uyup uymadığını burada görürsün.</Text>
      </Card>
    );
  }
  const driver = data.driver;
  return (
    <Card>
      <SectionTitle>{data.listing.fits ? 'NEDEN SANA UYGUN' : 'ARACINA UYMUYOR'}</SectionTitle>
      {data.checks.map((check) => (
        <View key={check.rule} style={styles.fitRow}>
          <Text style={[styles.fitMark, check.ok ? styles.fitOk : styles.fitBad]}>{check.ok ? '✓' : '!'}</Text>
          <Text style={[styles.fitText, !check.ok && styles.fitTextBad]}>{fitLine(check, data.listing, driver)}</Text>
        </View>
      ))}
    </Card>
  );
}

function ReturnLoads({ data, onOpen }: { data: MarketDetail; onOpen: (listing: MarketListing) => void }) {
  return (
    <View style={styles.returns}>
      <View style={styles.returnsHead}>
        <Text style={styles.section}>DÖNÜŞ YÜKLERİ</Text>
        <Text style={styles.muted}>
          {data.listing.delivery.district}&apos;e 50 km içinde
        </Text>
      </View>
      {data.returnLoads.length === 0 ? <Text style={styles.muted}>Teslimden sonraki 3 gün için şimdilik uygun dönüş yükü yok.</Text> : null}
      {data.returnLoads.map((load) => (
        <Pressable
          key={load.id}
          accessibilityRole="button"
          accessibilityLabel={`Dönüş yükü: ${load.pickup.province} → ${load.delivery.province}`}
          onPress={() => onOpen(load)}
          style={styles.returnCard}>
          <View style={styles.flex}>
            <Text style={styles.returnRoute}>
              {load.pickup.province} ({load.pickup.district}) → {load.delivery.province} ({load.delivery.district})
            </Text>
            <Text style={styles.muted}>{windowText(load.pickup.from, load.pickup.to)}</Text>
          </View>
          <Text style={styles.returnNet}>{money(load.driverPayout)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 32 },
  body: { marginTop: 20, gap: 12 },
  hero: { gap: 4 },
  title: { fontSize: 28, fontWeight: '700', lineHeight: 32, color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  payout: { padding: 16, gap: 4, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.successBorder, backgroundColor: 'rgba(92,201,138,0.10)' },
  payoutLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  payoutValue: { fontSize: 40, fontWeight: '700', color: colors.success },
  payoutSub: { fontSize: 14, color: colors.textSecondary },
  fitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  fitMark: { width: 22, height: 22, borderRadius: 11, overflow: 'hidden', textAlign: 'center', lineHeight: 22, fontSize: 13, fontWeight: '700' },
  fitOk: { backgroundColor: 'rgba(92,201,138,0.18)', color: colors.success },
  fitBad: { backgroundColor: 'rgba(217,58,58,0.18)', color: colors.dangerText },
  fitText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.text },
  fitTextBad: { color: colors.dangerText },
  returns: { marginTop: 10, gap: 8 },
  returnsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textSecondary },
  returnCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  returnRoute: { fontSize: 15, fontWeight: '600', color: colors.text },
  returnNet: { fontSize: 16, fontWeight: '700', color: colors.success },
});
