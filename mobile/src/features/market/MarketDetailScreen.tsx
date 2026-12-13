import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { cityCode } from '@/features/home/homeModel';
import { dateTime, km, money, windowText } from '@/features/listings/format';
import { Card, Row, RouteTimeline, SectionTitle, WizardLayout } from '@/features/listings/ListingUi';
import { cargoLabel } from '@/features/listings/listingModel';
import { ADR, trailerLabel } from '@/features/preferences/texts';
import { RequestFooter, type ListingSummary } from '@/features/matching/RequestFooter';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { averageText } from '@/features/ratings/ratingModel';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { ErrorNote } from '@/ui/components';
import { TicketCard } from '@/ui/TicketCard';
import { colors, radius, shadow } from '@/ui/theme';
import { withSuffix } from '@/ui/turkishSuffix';

import type { Coordinates, MarketDetail, MarketListing } from './api';
import { fitLine, nearText } from './searchModel';
import { useMarketDetail } from './useMarket';
import { Tappable } from '@/ui/Tappable';

type Props = { id: string; origin: Coordinates | null };

/** Son 24 saatte yayınlanan ilan başlıkta "YENİ" rozetiyle gösterilir. */
const NEW_MS = 24 * 60 * 60 * 1000;

/**
 * UC-03 adım 6: şoförün gördüğü ilan detayı (tasarım: B3 "koyu bilet"). Koyu başlıkta şoföre geçecek tutar, üstüne
 * binen ilan bileti (koçanda kaç koşulun tuttuğu), uygunluk, yolculuk, işveren ve dönüş yükleri; altta UC-04 "İşi al".
 */
export function MarketDetailScreen({ id, origin }: Props) {
  const router = useRouter();
  const detail = useMarketDetail(id, origin);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/pazar'));
  const data = detail.data;

  const footer = data ? <RequestFooter listingId={id} fits={data.listing.fits} payout={data.listing.driverPayout} summary={summaryOf(data.listing)} /> : undefined;
  const header = <Hero data={data ?? null} onBack={back} />;

  return (
    <WizardLayout header={header} footer={footer} page={0}>
      {detail.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {detail.error ? (
        <View style={styles.loading}>
          <ErrorNote>{detail.error instanceof ApiError ? detail.error.message : 'İlan yüklenemedi.'}</ErrorNote>
        </View>
      ) : null}
      {data ? (
        <Body
          data={data}
          origin={origin}
          onOpen={(listing) =>
            router.push({ pathname: '/pazar/[id]', params: { id: listing.id, originLat: String(origin?.latitude ?? ''), originLng: String(origin?.longitude ?? '') } })
          }
        />
      ) : null}
    </WizardLayout>
  );
}

function summaryOf(listing: MarketListing): ListingSummary {
  return {
    from: { code: cityCode(listing.pickup.province), place: listing.pickup.district },
    to: { code: cityCode(listing.delivery.province), place: listing.delivery.district },
    middle: km(listing.distanceKm),
    line: `${cargoLabel(listing.cargoType)} · ${String(listing.weightTons).replace('.', ',')} t · ${trailerLabel(listing.requiredTrailer)}`,
    note: windowText(listing.pickup.from, listing.pickup.to),
  };
}

function Hero({ data, onBack }: { data: MarketDetail | null; onBack: () => void }) {
  const listing = data?.listing;
  const [now] = useState(() => Date.now());
  const fresh = listing ? now - new Date(listing.createdAt).getTime() < NEW_MS : false;
  const title = listing ? `${listing.pickup.province} → ${listing.delivery.province}` : 'Yük ilanı';
  return (
    <DarkHero backLabel="Yük pazarına dön" onBack={onBack} title={title} pill={fresh ? { label: 'YENİ', tone: 'accent' } : null} overlap={!!data}>
      {data && listing ? (
        <>
          <Text style={heroText.label}>Sana geçecek</Text>
          <Text accessibilityRole="header" style={heroText.amount}>
            {money(listing.driverPayout)}
          </Text>
          <Text style={heroText.line}>
            Navlun {money(listing.freight)} − platform payı %{Math.round(data.platformFeeRate * 100)} · {money(Math.round(listing.payoutPerKm))} / km
          </Text>
        </>
      ) : null}
    </DarkHero>
  );
}

/** Koçanda kaç uygunluk koşulunun tuttuğu; şoförün aracı ve tercihleri yoksa ilanın yük ağırlığı. */
function fitStub(data: MarketDetail): { kicker: string; amount: string; sub?: string } {
  const listing = data.listing;
  if (!data.driver || data.checks.length === 0) {
    return { kicker: 'YÜK', amount: `${String(listing.weightTons).replace('.', ',')} t`, sub: listing.palletCount ? `${listing.palletCount} palet` : undefined };
  }
  const ok = data.checks.filter((c) => c.ok).length;
  return { kicker: listing.fits ? 'UYGUN' : 'UYMUYOR', amount: `${ok}/${data.checks.length}`, sub: 'koşul tutuyor' };
}

function Body({ data, origin, onOpen }: { data: MarketDetail; origin: Coordinates | null; onOpen: (listing: MarketListing) => void }) {
  const listing = data.listing;
  const summary = summaryOf(listing);
  const near = origin ? `${nearText(listing.distanceToPickupKm).replace('Sana', 'Konumuna')} · ` : '';
  return (
    <View style={styles.body}>
      <View style={styles.ticket}>
        <TicketCard
          accessibilityLabel={`${listing.pickup.province} → ${listing.delivery.province}, ${listing.fits ? 'aracına uygun' : 'aracına uymuyor'}`}
          tone={listing.fits ? 'highlight' : 'plain'}
          note={summary.note}
          from={summary.from}
          to={summary.to}
          middle={summary.middle}
          line={summary.line}
          stub={fitStub(data)}
        />
      </View>
      <Text style={styles.published}>Yayınlandı {dateTime(listing.createdAt)}</Text>

      <FitCard data={data} />

      <Card>
        <SectionTitle>YOLCULUK</SectionTitle>
        <RouteTimeline
          pickup={{
            title: `Yükleme · ${listing.pickup.province} · ${listing.pickup.district}`,
            address: `Yükleme: ${windowText(listing.pickup.from, listing.pickup.to)}`,
            when: `${near}açık adres eşleşince görünür`,
          }}
          delivery={{
            title: `Teslim · ${listing.delivery.province} · ${listing.delivery.district}`,
            address: `Teslim: ${windowText(listing.delivery.from, listing.delivery.to)}`,
            when: '',
          }}
          middle={`≈ ${km(listing.distanceKm)} · yaklaşık ${data.minTransitHours} saat yol`}
        />
      </Card>

      <ShipperCard listing={listing} />

      <Card>
        <SectionTitle>YÜK</SectionTitle>
        <CargoRows listing={listing} />
      </Card>

      <ReturnLoads data={data} onOpen={onOpen} />
    </View>
  );
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr'))
    .join('');
}

/** İşveren: ad (profile bağlantı) ve puan; telefon eşleşince açılır (UC-04 adım 6). */
function ShipperCard({ listing }: { listing: MarketListing }) {
  return (
    <View style={styles.party}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(listing.companyName)}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.kicker}>İŞVEREN</Text>
        <ProfileLink userId={listing.shipperId} name={listing.companyName} style={styles.partyName} />
        <Text style={styles.muted}>{averageText(listing.shipperRating, listing.shipperRatingCount)} · telefon eşleşince açılır</Text>
      </View>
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
      <View style={styles.chips}>
        {data.checks.map((check) => (
          <View key={check.rule} style={[styles.chip, check.ok ? styles.chipOk : styles.chipBad]}>
            <Text style={[styles.chipMark, check.ok ? styles.okText : styles.badText]}>{check.ok ? '✓' : '!'}</Text>
            <Text style={[styles.chipText, check.ok ? styles.okText : styles.badText]}>{fitLine(check, data.listing, driver)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function ReturnLoads({ data, onOpen }: { data: MarketDetail; onOpen: (listing: MarketListing) => void }) {
  return (
    <View style={styles.returns}>
      <View style={styles.returnsHead}>
        <Text style={styles.kicker}>DÖNÜŞ YÜKLERİ</Text>
        <Text style={styles.muted}>{withSuffix(data.listing.delivery.district, 'dative')} 50 km içinde</Text>
      </View>
      {data.returnLoads.length === 0 ? <Text style={styles.muted}>Teslimden sonraki 3 gün için şimdilik uygun dönüş yükü yok.</Text> : null}
      {data.returnLoads.map((load) => (
        <Tappable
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
        </Tappable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 32 },
  body: { gap: 12 },
  ticket: { marginTop: -100, borderRadius: radius.sheet - 4, ...shadow, shadowOpacity: 0.2 },
  published: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md },
  chipOk: { backgroundColor: colors.successSoft },
  chipBad: { backgroundColor: colors.dangerSoft },
  chipMark: { fontSize: 13, fontWeight: '800' },
  chipText: { flexShrink: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  okText: { color: colors.success },
  badText: { color: colors.dangerText },
  party: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.sheet - 4, backgroundColor: colors.surface },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, fontWeight: '800', color: colors.accent },
  partyName: { fontSize: 16, fontWeight: '700', color: colors.link },
  returns: { marginTop: 4, padding: 16, gap: 8, borderRadius: radius.sheet - 4, backgroundColor: colors.accentSoft },
  returnsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  returnCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.lg, backgroundColor: colors.surface },
  returnRoute: { fontSize: 15, fontWeight: '600', color: colors.text },
  returnNet: { fontSize: 16, fontWeight: '700', color: colors.success },
});
