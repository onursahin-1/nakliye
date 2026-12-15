import { useRouter } from 'expo-router';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime, km, money, windowText } from '@/features/listings/format';
import { Card, Divider, Row, SectionTitle, WizardLayout } from '@/features/listings/ListingUi';
import { ProgressNotes, ReceiptCard, receiptOf } from '@/features/matching/JobExtras';
import { PhotoButton } from '@/features/matching/PhotoButton';
import { cargoLabel } from '@/features/listings/listingModel';
import { trailerLabel } from '@/features/preferences/texts';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { RatingCard } from '@/features/ratings/RatingCard';
import { averageText } from '@/features/ratings/ratingModel';
import { useRatingProfile } from '@/features/ratings/useRatings';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero, heroText, LIVE, type HeroPill } from '@/ui/DarkHero';
import { ArrowRightIcon, CheckIcon, NavigationIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { colors, radius, shadow } from '@/ui/theme';

import type { Job, JobEvent, JobStatus, JobStop, Party } from './api';
import { JobActions } from './JobActions';
import { JOB_STATUS, moneyBannerText, phoneText } from './matchingModel';
import { useJob } from './useMatching';

/**
 * UC-04 adım 6: eşleşmeden sonra iki tarafın gördüğü iş (tasarım: B3 "koyu bilet"). Koyu başlıkta durum ve beş adımlı
 * ilerleme, üstüne binen "Sıradaki adım" kartı; açık adres, telefonlar ve yol tarifi burada açılır.
 */
export function JobDetailScreen({ id, initialStars }: { id: string; initialStars?: number }) {
  const router = useRouter();
  const job = useJob(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const header = <Hero job={job.data ?? null} onBack={back} />;

  return (
    <WizardLayout header={header} page={0}>
      {job.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {job.error ? (
        <View style={styles.loading}>
          <ErrorNote>{job.error instanceof ApiError ? job.error.message : 'İş yüklenemedi.'}</ErrorNote>
        </View>
      ) : null}
      {job.data ? <Body job={job.data} initialStars={initialStars} /> : null}
    </WizardLayout>
  );
}

/** İlerleme adımları; durum adlarından ayrı kısa etiketler. */
const STEPS = ['Eşleşme', 'Yükleme', 'Yol', 'Teslim', 'Onay'];
const STEP_INDEX: Partial<Record<JobStatus, number>> = { matched: 0, loaded: 1, inTransit: 2, delivered: 3, disputed: 3, completed: 4 };

function pillOf(status: JobStatus): HeroPill {
  const tone = status === 'cancelled' || status === 'disputed' ? 'muted' : 'live';
  return { label: JOB_STATUS[status], tone };
}

function Hero({ job, onBack }: { job: Job | null; onBack: () => void }) {
  const index = job ? STEP_INDEX[job.status] : undefined;
  return (
    <DarkHero backLabel="Geri dön" onBack={onBack} title="İş" pill={job ? pillOf(job.status) : null} overlap={!!job}>
      {job ? (
        <>
          <Text accessibilityRole="header" style={heroText.big}>
            {job.pickup.province} → {job.delivery.province}
          </Text>
          <Text style={heroText.line}>{moneyBannerText(job.status, job.dispute)}</Text>
          {index !== undefined ? <Stepper index={index} /> : null}
        </>
      ) : null}
    </DarkHero>
  );
}

/** Tamamlanan adımlar yeşil, sıradaki sarı. */
function Stepper({ index }: { index: number }) {
  const done = index === STEPS.length - 1;
  return (
    <View style={styles.stepper} accessible accessibilityLabel={`İlerleme: ${index + 1} / ${STEPS.length}, ${STEPS[index]}`}>
      {STEPS.map((label, i) => (
        <StepItem key={label} label={label} state={stepState(i, index, done)} line={i < STEPS.length - 1} lineDone={i < index} />
      ))}
    </View>
  );
}

type StepState = 'done' | 'next' | 'todo';

function stepState(i: number, index: number, finished: boolean): StepState {
  if (i <= index) return 'done';
  return i === index + 1 && !finished ? 'next' : 'todo';
}

function StepItem({ label, state, line, lineDone }: { label: string; state: StepState; line: boolean; lineDone: boolean }) {
  return (
    <View style={styles.stepCol}>
      {line ? <View style={[styles.stepLine, lineDone && styles.stepLineDone]} /> : null}
      <View style={[styles.stepDot, state === 'done' && styles.stepDotDone, state === 'next' && styles.stepDotNext]}>
        {state === 'done' ? <CheckIcon size={12} color={colors.ink} /> : null}
        {state === 'next' ? <View style={styles.stepInner} /> : null}
      </View>
      <Text style={[styles.stepLabel, state === 'done' && styles.stepLabelDone, state === 'next' && styles.stepLabelNext]}>{label}</Text>
    </View>
  );
}

function Body({ job, initialStars }: { job: Job; initialStars?: number }) {
  const userId = useAuthStore((state) => state.user?.id);
  const role = job.driver.id === userId ? 'driver' : 'shipper';
  const sides = sidesOf(job, role);
  return (
    <View style={styles.body}>
      <View style={styles.next}>
        <JobActions job={job} role={role} />
      </View>

      <ProgressNotes job={job} />

      <Contact {...sides.other} showRating jobId={job.id} />
      {role === 'driver' ? <ReturnLoadsEntry job={job} /> : null}

      <RatingCard
        jobId={job.id}
        initialStars={initialStars}
        completed={job.status === 'completed'}
        rateeId={role === 'driver' ? job.shipper.id : job.driver.id}
        rateeRole={role === 'driver' ? 'shipper' : 'driver'}
        rateeName={role === 'driver' ? job.shipper.name : job.driver.name}
      />

      <Card>
        <SectionTitle>YOLCULUK</SectionTitle>
        <Stop kind="A" label="Yükleme" stop={job.pickup} />
        <Text style={styles.transit}>≈ {km(job.distanceKm)}</Text>
        <Stop kind="B" label="Teslim" stop={job.delivery} />
      </Card>

      <PriceCard job={job} />

      <Contact {...sides.self} />

      <Timeline jobId={job.id} events={job.events} />
    </View>
  );
}

type Side = { title: string; party: Party; extra: string | null };

/** Karşı taraf (ara/mesaj düğmeli) ve kullanıcının kendisi. */
function sidesOf(job: Job, role: 'driver' | 'shipper'): { other: Side; self: Side } {
  const shipper = { party: job.shipper, extra: null };
  const driver = { party: job.driver, extra: vehicleText(job) };
  return role === 'driver'
    ? { other: { title: 'İŞVEREN', ...shipper }, self: { title: 'ŞOFÖR · SEN', ...driver } }
    : { other: { title: 'ŞOFÖR', ...driver }, self: { title: 'İŞVEREN · SEN', ...shipper } };
}

function vehicleText(job: Job): string | null {
  return job.vehicle ? `${job.vehicle.plate} · ${trailerLabel(job.vehicle.trailer)}` : null;
}

/** Telefondaki harita uygulamasında yol tarifi (Google Haritalar bağlantısı; uygulama yoksa tarayıcıda açılır). */
export function directionsUrl(stop: JobStop): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}`;
}

function Stop({ kind, label, stop }: { kind: 'A' | 'B'; label: string; stop: JobStop }) {
  return (
    <View style={styles.stop}>
      <View style={[styles.mark, kind === 'B' && styles.markB]}>
        <Text style={[styles.markText, kind === 'B' && styles.markTextB]}>{kind}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.stopTitle}>
          {stop.province} · {stop.district}
        </Text>
        <Text style={styles.muted}>{stop.address}</Text>
        <Text style={styles.muted}>
          {label}: {windowText(stop.from, stop.to)}
        </Text>
      </View>
      <Tappable
        accessibilityRole="link"
        accessibilityLabel={`${label} noktasına yol tarifi`}
        onPress={() => void Linking.openURL(directionsUrl(stop))}
        hitSlop={8}
        style={styles.route}>
        <NavigationIcon size={18} color={colors.link} />
        <Text style={styles.routeText}>Yol tarifi</Text>
      </Tappable>
    </View>
  );
}

/** Tamamlanan işte makbuz (UC-05 adım 5); öncesinde yük ve emanetteki tutar, bilet koçanıyla. */
function PriceCard({ job }: { job: Job }) {
  const receipt = receiptOf(job);
  if (receipt) return <ReceiptCard receipt={receipt} />;
  const held = job.status !== 'cancelled';
  return (
    <View style={styles.price}>
      <View style={styles.priceMain}>
        <SectionTitle>YÜK VE ÜCRET</SectionTitle>
        <Row label="Yük" value={`${cargoLabel(job.cargoType)} · ${String(job.weightTons).replace('.', ',')} ton`} />
        <Row label="Navlun" value={money(job.freight)} />
        <Row label="Platform payı" value={`−${money(job.platformFee)}`} />
        <Divider />
        <Row label="Şoföre geçecek" value={money(job.driverPayout)} strong tone="success" />
      </View>
      {held ? (
        <View style={styles.priceStub}>
          <View style={[styles.notch, styles.notchTop]} />
          <View style={[styles.notch, styles.notchBottom]} />
          <Text style={styles.stubKicker}>EMANETTE</Text>
          <Text style={styles.stubAmount}>{money(Math.round(job.driverPayout))}</Text>
        </View>
      ) : null}
    </View>
  );
}

const ACTOR: Record<JobEvent['actor'], string> = { driver: 'Şoför', shipper: 'İşveren', admin: 'Yönetici' };

/** UC-12 ve R9: her adım kim tarafından, ne zaman, fotoğraflı mı. */
function Timeline({ jobId, events }: { jobId: string; events: JobEvent[] }) {
  if (events.length === 0) return null;
  return (
    <Card>
      <SectionTitle>İŞİN GEÇMİŞİ</SectionTitle>
      {events.map((event, index) => {
        // Varış ve gecikme gibi açıklama kayıtları durumu değiştirmez; başlıkları kendi notudur, durum adı tekrar edilmez.
        const remark = index > 0 && events[index - 1].status === event.status && event.note !== null;
        return (
          <View key={event.id} style={styles.event}>
            <Text style={styles.name}>{remark ? event.note : JOB_STATUS[event.status]}</Text>
            <Text style={styles.muted}>
              {dateTime(event.at)} · {ACTOR[event.actor]}
            </Text>
            {event.note && !remark ? <Text style={styles.muted}>{event.note}</Text> : null}
            {event.hasPhoto ? (
              <PhotoButton
                path={`/jobs/${encodeURIComponent(jobId)}/events/${encodeURIComponent(event.id)}/photo`}
                label={`${JOB_STATUS[event.status]} fotoğrafı, ${dateTime(event.at)}`}
              />
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

type ContactProps = { title: string; party: Party; extra?: string | null; showRating?: boolean; jobId?: string };

/** Karşı taraf: profil, puan, telefon; `jobId` verilirse ara ve mesaj düğmeleri (UC-13). */
function Contact({ title, party, extra = null, showRating = false, jobId }: ContactProps) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      <View style={styles.contact}>
        <View style={styles.flex}>
          {showRating ? <ProfileLink userId={party.id} name={party.name} style={styles.name} /> : <Text style={styles.name}>{party.name}</Text>}
          {showRating ? <RatingSummaryLine userId={party.id} /> : null}
          {party.contactName ? <Text style={styles.muted}>Yetkili: {party.contactName}</Text> : null}
          {extra ? <Text style={styles.muted}>{extra}</Text> : null}
          <Text selectable style={styles.phone}>
            {phoneText(party.phone)}
          </Text>
        </View>
        {jobId ? <ContactButtons party={party} jobId={jobId} /> : null}
      </View>
    </Card>
  );
}

function ContactButtons({ party, jobId }: { party: Party; jobId: string }) {
  const router = useRouter();
  return (
    <View style={styles.contactButtons}>
      {party.phone ? (
        <Tappable accessibilityRole="button" accessibilityLabel={`${party.name} ara`} onPress={() => void Linking.openURL(`tel:${party.phone}`)} style={[styles.round, styles.call]}>
          <PhoneIcon />
        </Tappable>
      ) : null}
      <Tappable accessibilityRole="button" accessibilityLabel="Mesajlar" onPress={() => router.push({ pathname: '/mesajlar/[id]', params: { id: jobId } })} style={[styles.round, styles.chat]}>
        <ChatIcon />
      </Tappable>
    </View>
  );
}

/** UC-11 adım 1: devam eden işte şoför dönüş yüklerine bakar. */
function ReturnLoadsEntry({ job }: { job: Job }) {
  const router = useRouter();
  if (job.status === 'completed' || job.status === 'cancelled') return null;
  const params = { id: job.id, lat: String(job.delivery.latitude), lng: String(job.delivery.longitude), to: `${job.delivery.province}, ${job.delivery.district}` };
  return (
    <Tappable accessibilityRole="button" accessibilityLabel="Dönüş yükleri" onPress={() => router.push({ pathname: '/donus/[id]', params })} style={styles.returns}>
      <Text style={styles.returnsText}>
        <Text style={styles.returnsBold}>Dönüş yükleri</Text> · {job.delivery.district} çevresi
      </Text>
      <ArrowRightIcon size={18} color={colors.link} />
    </Tappable>
  );
}

/** UC-06 adım 5: karşı tarafın profil ortalaması. Yüklenemezse hiçbir şey gösterilmez. */
function RatingSummaryLine({ userId }: { userId: string }) {
  const profile = useRatingProfile(userId);
  if (!profile.data) return null;
  return <Text style={styles.rating}>{averageText(profile.data.average, profile.data.count)}</Text>;
}

const NOTCH = 18;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 32 },
  body: { gap: 12 },
  next: { marginTop: -100, borderRadius: radius.sheet - 4, ...shadow, shadowOpacity: 0.2 },
  stepper: { marginTop: 18, flexDirection: 'row' },
  stepCol: { flex: 1, alignItems: 'center', gap: 6 },
  stepLine: { position: 'absolute', top: 10, left: '50%', right: '-50%', marginLeft: 14, marginRight: 14, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#5A5D64' },
  stepLineDone: { borderStyle: 'solid', borderColor: LIVE },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#5A5D64', alignItems: 'center', justifyContent: 'center' },
  stepDotDone: { borderColor: LIVE, backgroundColor: LIVE },
  stepDotNext: { borderColor: colors.accent, backgroundColor: colors.accent },
  stepInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  stepLabel: { fontSize: 12, fontWeight: '700', color: '#8A8D93' },
  stepLabelDone: { color: colors.inkText },
  stepLabelNext: { color: colors.accent },
  stop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  mark: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  markB: { backgroundColor: colors.ink },
  markText: { fontSize: 11, fontWeight: '800', color: colors.accentText },
  markTextB: { color: colors.inkText },
  stopTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  transit: { marginLeft: 36, fontSize: 13, fontWeight: '700', color: colors.link },
  route: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  routeText: { fontSize: 14, fontWeight: '700', color: colors.link },
  price: { flexDirection: 'row', borderRadius: radius.sheet - 4, overflow: 'hidden', backgroundColor: colors.surface },
  priceMain: { flex: 1, padding: 16, gap: 8 },
  priceStub: { width: 104, alignItems: 'center', justifyContent: 'center', gap: 2, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.25)', backgroundColor: colors.accent },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.background },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  stubKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.accentText },
  stubAmount: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, color: colors.accentText },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactButtons: { flexDirection: 'row', gap: 8 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  call: { backgroundColor: colors.successSoft },
  chat: { backgroundColor: colors.ink },
  returns: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: radius.xl + 2, backgroundColor: colors.accentSoft },
  returnsText: { flex: 1, fontSize: 15, color: colors.text },
  returnsBold: { fontWeight: '700' },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  phone: { fontSize: 18, fontWeight: '700', color: colors.link },
  rating: { fontSize: 14, fontWeight: '600', color: colors.link },
  event: { gap: 2, paddingVertical: 4 },
});

function PhoneIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.success} strokeWidth={2} strokeLinejoin="round">
      <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
    </Svg>
  );
}

function ChatIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round">
      <Path d="M4 5h16v11H9l-5 4z" />
    </Svg>
  );
}
