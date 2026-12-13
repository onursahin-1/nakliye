import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { cityCode } from '@/features/home/homeModel';
import { ListingRequests } from '@/features/matching/ListingRequests';
import { useListingRequests } from '@/features/matching/useMatching';
import { ADR, trailerLabel } from '@/features/preferences/texts';
import { ErrorNote } from '@/ui/components';
import { ChevronLeftIcon } from '@/ui/icons';
import { TicketCard } from '@/ui/TicketCard';
import { Tappable } from '@/ui/Tappable';
import { colors, radius, shadow } from '@/ui/theme';

import type { ListingStatus, ListingView, StopView } from './api';
import { clock, dateTime, dayLabel, km, money, windowText } from './format';
import { Card, Divider, Row, SectionTitle, WizardLayout } from './ListingUi';
import { ListingActions } from './ListingActions';
import { cargoLabel } from './listingModel';
import { LISTING_STATUS } from './ShipperListings';
import { useMyListings } from './useListings';

/** Sunucudaki kuralla aynı ortalama hız (km/sa). */
const AVERAGE_SPEED = 70;

/**
 * İşverenin kendi ilanının ayrıntısı (tasarım: B3 "koyu bilet"): koyu başlıkta durum ve bekleyen talep sayısı,
 * üstüne binen ilan bileti, talepler, yolculuk adımları, yük ve ücret. Veri "İlanlarım" listesinden gelir.
 */
export function ListingDetailScreen({ id }: { id: string }) {
  const router = useRouter();
  const mine = useMyListings(true);
  const listing = mine.data?.find((l) => l.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const header = <Hero listing={listing ?? null} onBack={back} />;

  return (
    <WizardLayout header={header} page={0}>
      {mine.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {!mine.isPending && !listing ? (
        <View style={styles.loading}>
          <ErrorNote>{mine.error instanceof ApiError ? mine.error.message : 'Bu ilan bulunamadı.'}</ErrorNote>
        </View>
      ) : null}
      {listing ? <Detail listing={listing} /> : null}
    </WizardLayout>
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
    cancelled: { title: 'İlan iptal edildi', text: listing.cancelReason ? `Gerekçe: ${listing.cancelReason}` : 'Yük pazarında görünmüyor.' },
    expired: { title: 'Yükleme zamanı geçti', text: 'İlan artık yük pazarında görünmüyor.' },
  };
  return texts[listing.status];
}

/** Yayındaki ilanda yanıt bekleyen şoför talepleri (işverenin kendi teklifleri sayılmaz). */
function usePendingCount(listing: ListingView | null): number {
  const published = listing?.status === 'published';
  const requests = useListingRequests(published ? listing.id : '', published);
  return (requests.data ?? []).filter((r) => r.status === 'pending' && r.direction === 'driverRequest').length;
}

/** Koyu başlık: geri, durum rozeti, büyük satır (bekleyen talep sayısı ya da durum) ve açıklaması. */
function Hero({ listing, onBack }: { listing: ListingView | null; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const pending = usePendingCount(listing);
  const info = listing ? banner(listing) : null;
  const status = listing ? LISTING_STATUS[listing.status] : null;
  return (
    <View style={[styles.hero, { paddingTop: insets.top + 12 }, listing && styles.heroWithTicket]}>
      <View style={styles.heroTop}>
        <Tappable accessibilityRole="button" accessibilityLabel="İlanlarıma dön" onPress={onBack} hitSlop={8} style={styles.back}>
          <ChevronLeftIcon size={22} color={colors.inkText} />
        </Tappable>
        <Text style={styles.heroTitle}>İlan detayı</Text>
        {status ? (
          <View style={styles.status}>
            <View style={[styles.statusDot, { backgroundColor: listing?.status === 'published' ? '#5BD08A' : colors.inkMuted }]} />
            <Text style={styles.statusText}>{status.label}</Text>
          </View>
        ) : null}
      </View>
      {listing && info ? (
        <View style={styles.heroBody}>
          {pending > 0 ? (
            <Text accessibilityRole="header" style={styles.big}>
              <Text style={styles.bigNumber}>{pending} </Text>
              şoför bu yükü istiyor
            </Text>
          ) : (
            <Text accessibilityRole="header" style={styles.big}>
              {listing.pickup.province} → {listing.delivery.province}
            </Text>
          )}
          <Text style={styles.heroLine}>{info.title}</Text>
          <Text style={styles.heroMuted}>{info.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Detail({ listing }: { listing: ListingView }) {
  const hours = Math.ceil(listing.distanceKm / AVERAGE_SPEED);
  const rate = Math.round((listing.platformFee / listing.freight) * 100);
  return (
    <View style={styles.body}>
      <View style={styles.ticket}>
        <TicketCard
          accessibilityLabel={`${listing.pickup.province} → ${listing.delivery.province}, ${money(listing.freight)}`}
          tone="highlight"
          note={windowText(listing.pickup.from, listing.pickup.to)}
          from={{ code: cityCode(listing.pickup.province), place: listing.pickup.district }}
          to={{ code: cityCode(listing.delivery.province), place: listing.delivery.district }}
          middle={km(listing.distanceKm)}
          line={`${cargoLabel(listing.cargoType)} · ${String(listing.weightTons).replace('.', ',')} t · ${trailerLabel(listing.requiredTrailer)}`}
          stub={{ kicker: 'NAVLUN', amount: money(listing.freight), sub: listing.palletCount ? `${listing.palletCount} palet` : undefined }}
        />
      </View>
      <Text style={styles.published}>
        Yayınlandı {dateTime(listing.createdAt)}
        {listing.revisedAt ? ` · düzenlendi ${dateTime(listing.revisedAt)}` : ''} · ≈ {km(listing.distanceKm)}
      </Text>

      <ListingRequests listingId={listing.id} status={listing.status} freight={listing.freight} />

      <Card>
        <SectionTitle>YOLCULUK</SectionTitle>
        <Journey listing={listing} hours={hours} />
      </Card>

      <Card>
        <SectionTitle>YÜK</SectionTitle>
        <CargoRows listing={listing} />
      </Card>

      <Card>
        <SectionTitle>ÜCRET</SectionTitle>
        <Row label="Navlun" value={money(listing.freight)} />
        <Row label={`Platform payı (%${rate})`} value={`−${money(listing.platformFee)}`} />
        <Divider />
        <Row label="Şoföre geçecek" value={money(listing.driverPayout)} strong tone="success" />
      </Card>

      <ListingActions listing={listing} />
    </View>
  );
}

type StepState = 'done' | 'now' | 'next';

/** Yayından teslime adımlar; her durağın adresi ve zaman aralığı. */
function Journey({ listing, hours }: { listing: ListingView; hours: number }) {
  const matched = listing.status === 'matched';
  const choosing: StepState = matched ? 'done' : listing.status === 'published' ? 'now' : 'next';
  return (
    <View style={styles.journey}>
      <Step state="done" title="Yayınlandı" lines={[dateTime(listing.createdAt)]} />
      <Step state={choosing} title={matched ? 'Şoför seçildi' : 'Şoför seçimi'} lines={[matched ? 'İş başladı; ayrıntılar işin sayfasında.' : 'Talepleri yukarıdan yanıtla.']} />
      <Step
        state="next"
        title={`Yükleme · ${listing.pickup.province} · ${listing.pickup.district}`}
        lines={[listing.pickup.address, `Yükleme: ${windowText(listing.pickup.from, listing.pickup.to)}`]}
      />
      <Text style={styles.transit}>≈ {km(listing.distanceKm)} · yaklaşık {hours} saat yol</Text>
      <Step
        state="next"
        title={`Teslim · ${listing.delivery.province} · ${listing.delivery.district}`}
        lines={[listing.delivery.address, `Teslim: ${windowText(listing.delivery.from, listing.delivery.to)}`]}
        last
      />
    </View>
  );
}

function Step({ state, title, lines, last = false }: { state: StepState; title: string; lines: string[]; last?: boolean }) {
  return (
    <View style={styles.step}>
      <View style={styles.rail}>
        <View style={[styles.dot, state === 'done' && styles.dotDone, state === 'now' && styles.dotNow]}>{state === 'now' ? <View style={styles.dotInner} /> : null}</View>
        {last ? null : <View style={styles.line} />}
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, state === 'next' && styles.stepTitleNext]}>{title}</Text>
        {lines.map((line) => (
          <Text key={line} style={styles.stepLine}>
            {line}
          </Text>
        ))}
      </View>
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

const styles = StyleSheet.create({
  loading: { marginTop: 32 },
  hero: { paddingHorizontal: 20, paddingBottom: 26, backgroundColor: colors.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  heroWithTicket: { paddingBottom: 120 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.inkRaised, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { flex: 1, fontSize: 17, color: colors.inkMuted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.inkRaised },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 14, fontWeight: '700', color: colors.inkText },
  heroBody: { marginTop: 18, gap: 4 },
  big: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6, color: colors.inkText },
  bigNumber: { fontSize: 44, color: colors.accent },
  heroLine: { marginTop: 4, fontSize: 15, fontWeight: '700', color: colors.inkText },
  heroMuted: { fontSize: 14, color: colors.inkMuted },
  body: { gap: 12 },
  ticket: { marginTop: -118, borderRadius: radius.sheet - 4, ...shadow, shadowOpacity: 0.2 },
  published: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  journey: { gap: 0 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { width: 22, alignItems: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.inputBorder, alignItems: 'center', justifyContent: 'center' },
  dotDone: { borderColor: colors.success, backgroundColor: colors.success },
  dotNow: { borderColor: colors.accent, backgroundColor: colors.accent },
  dotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  line: { flex: 1, width: 2, minHeight: 12, marginVertical: 2, backgroundColor: colors.border },
  stepText: { flex: 1, paddingBottom: 14, gap: 2 },
  stepTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  stepTitleNext: { color: colors.textSecondary },
  stepLine: { fontSize: 13, color: colors.textMuted },
  transit: { marginLeft: 34, marginTop: -6, marginBottom: 10, fontSize: 13, color: colors.info },
});
