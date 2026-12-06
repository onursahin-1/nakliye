import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime, km, money, windowText } from '@/features/listings/format';
import { Card, Divider, FormLayout, Row, RouteTimeline, SectionTitle, TopBar } from '@/features/listings/ListingUi';
import { ProgressNotes, ReceiptCard, receiptOf } from '@/features/matching/JobExtras';
import { PhotoButton } from '@/features/matching/PhotoButton';
import { cargoLabel } from '@/features/listings/listingModel';
import { trailerLabel } from '@/features/preferences/texts';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { RatingCard } from '@/features/ratings/RatingCard';
import { averageText } from '@/features/ratings/ratingModel';
import { useRatingProfile } from '@/features/ratings/useRatings';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote, SecondaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { Job, JobEvent, JobStop, Party } from './api';
import { JobActions } from './JobActions';
import { JOB_STATUS, moneyBannerText, phoneText } from './matchingModel';
import { useJob } from './useMatching';

/** UC-04 adım 6: eşleşmeden sonra iki tarafın gördüğü iş; açık adres ve telefonlar burada açılır. */
export function JobDetailScreen({ id }: { id: string }) {
  const router = useRouter();
  const job = useJob(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <FormLayout>
      <TopBar title="İş" backLabel="Geri dön" onBack={back} />
      {job.isPending ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}
      {job.error ? (
        <View style={styles.loading}>
          <ErrorNote>{job.error instanceof ApiError ? job.error.message : 'İş yüklenemedi.'}</ErrorNote>
        </View>
      ) : null}
      {job.data ? <Body job={job.data} /> : null}
    </FormLayout>
  );
}

function stop(label: string, value: JobStop) {
  return { title: `${value.province} · ${value.district}`, address: value.address, when: `${label}: ${windowText(value.from, value.to)}` };
}

function Body({ job }: { job: Job }) {
  const userId = useAuthStore((state) => state.user?.id);
  const role = job.driver.id === userId ? 'driver' : 'shipper';
  return (
    <View style={styles.body}>
      <Text accessibilityRole="header" style={styles.title}>
        {job.pickup.province} → {job.delivery.province}
      </Text>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>{JOB_STATUS[job.status]}</Text>
        <Text style={styles.bannerText}>{moneyBannerText(job.status, job.dispute)}</Text>
      </View>

      <ProgressNotes job={job} />

      <JobActions job={job} role={role} />

      <MessagesEntry jobId={job.id} />
      {role === 'driver' ? <ReturnLoadsEntry job={job} /> : null}

      <RatingCard
        jobId={job.id}
        completed={job.status === 'completed'}
        rateeId={role === 'driver' ? job.shipper.id : job.driver.id}
        rateeRole={role === 'driver' ? 'shipper' : 'driver'}
        rateeName={role === 'driver' ? job.shipper.name : job.driver.name}
      />

      <Card>
        <SectionTitle>GÜZERGAH VE ZAMAN</SectionTitle>
        <RouteTimeline pickup={stop('Yükleme', job.pickup)} delivery={stop('Teslim', job.delivery)} middle={`≈ ${km(job.distanceKm)}`} />
      </Card>

      <Contact title="İŞVEREN" party={job.shipper} showRating={role === 'driver'} />
      <Contact
        title="ŞOFÖR"
        party={job.driver}
        extra={job.vehicle ? `${job.vehicle.plate} · ${trailerLabel(job.vehicle.trailer)}` : null}
        showRating={role === 'shipper'}
      />

      <PriceCard job={job} />

      <Timeline jobId={job.id} events={job.events} />
    </View>
  );
}

/** Tamamlanan işte makbuz (UC-05 adım 5); öncesinde yük ve beklenen ücret. */
function PriceCard({ job }: { job: Job }) {
  const receipt = receiptOf(job);
  if (receipt) return <ReceiptCard receipt={receipt} />;
  return (
    <Card>
      <SectionTitle>YÜK VE ÜCRET</SectionTitle>
      <Row label="Yük" value={`${cargoLabel(job.cargoType)} · ${String(job.weightTons).replace('.', ',')} ton`} />
      <Row label="Navlun" value={money(job.freight)} />
      <Row label="Platform payı" value={`−${money(job.platformFee)}`} />
      <Divider />
      <Row label="Şoföre geçecek" value={money(job.driverPayout)} strong tone="success" />
    </Card>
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

function Contact({ title, party, extra = null, showRating = false }: { title: string; party: Party; extra?: string | null; showRating?: boolean }) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      {showRating ? <ProfileLink userId={party.id} name={party.name} style={styles.name} /> : <Text style={styles.name}>{party.name}</Text>}
      {showRating ? <RatingSummaryLine userId={party.id} /> : null}
      {party.contactName ? <Text style={styles.muted}>Yetkili: {party.contactName}</Text> : null}
      {extra ? <Text style={styles.muted}>{extra}</Text> : null}
      <Text selectable style={styles.phone}>
        {phoneText(party.phone)}
      </Text>
    </Card>
  );
}

/** UC-11 adım 1: devam eden işte şoför dönüş yüklerine bakar. */
function ReturnLoadsEntry({ job }: { job: Job }) {
  const router = useRouter();
  if (job.status === 'completed' || job.status === 'cancelled') return null;
  const params = { id: job.id, lat: String(job.delivery.latitude), lng: String(job.delivery.longitude), to: `${job.delivery.province}, ${job.delivery.district}` };
  return <SecondaryButton label="Dönüş yükleri" onPress={() => router.push({ pathname: '/donus/[id]', params })} />;
}

/** UC-13: iş üzerinden yazışma. */
function MessagesEntry({ jobId }: { jobId: string }) {
  const router = useRouter();
  return <SecondaryButton label="Mesajlar" onPress={() => router.push({ pathname: '/mesajlar/[id]', params: { id: jobId } })} />;
}

/** UC-06 adım 5: karşı tarafın profil ortalaması. Yüklenemezse hiçbir şey gösterilmez. */
function RatingSummaryLine({ userId }: { userId: string }) {
  const profile = useRatingProfile(userId);
  if (!profile.data) return null;
  return <Text style={styles.rating}>{averageText(profile.data.average, profile.data.count)}</Text>;
}

const styles = StyleSheet.create({
  loading: { marginTop: 32 },
  body: { marginTop: 20, gap: 12 },
  title: { fontSize: 28, fontWeight: '700', lineHeight: 32, color: colors.text },
  banner: { padding: 14, gap: 4, borderRadius: radius.card, borderWidth: 1, borderColor: colors.successBorder, backgroundColor: colors.successSoft },
  bannerTitle: { fontSize: 16, fontWeight: '700', color: colors.success },
  bannerText: { fontSize: 13, color: colors.textSecondary },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  phone: { fontSize: 18, fontWeight: '700', color: colors.link },
  rating: { fontSize: 14, fontWeight: '600', color: colors.link },
  event: { gap: 2, paddingVertical: 4 },
});
