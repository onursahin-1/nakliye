import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { dateTime, km, money, windowText } from '@/features/listings/format';
import { Card, Divider, FormLayout, Row, RouteTimeline, SectionTitle, TopBar } from '@/features/listings/ListingUi';
import { cargoLabel } from '@/features/listings/listingModel';
import { trailerLabel } from '@/features/preferences/texts';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { Job, JobEvent, JobStop, Party } from './api';
import { JobActions } from './JobActions';
import { JOB_STATUS, phoneText } from './matchingModel';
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
        <Text style={styles.bannerText}>{job.status === 'completed' ? 'Ödeme şoföre aktarıldı.' : 'Navlun emanette. Teslim onaylanınca şoföre aktarılır.'}</Text>
      </View>

      <JobActions job={job} role={role} />

      <Card>
        <SectionTitle>GÜZERGAH VE ZAMAN</SectionTitle>
        <RouteTimeline pickup={stop('Yükleme', job.pickup)} delivery={stop('Teslim', job.delivery)} middle={`≈ ${km(job.distanceKm)}`} />
      </Card>

      <Contact title="İŞVEREN" party={job.shipper} />
      <Contact title="ŞOFÖR" party={job.driver} extra={job.vehicle ? `${job.vehicle.plate} · ${trailerLabel(job.vehicle.trailer)}` : null} />

      <Card>
        <SectionTitle>YÜK VE ÜCRET</SectionTitle>
        <Row label="Yük" value={`${cargoLabel(job.cargoType)} · ${String(job.weightTons).replace('.', ',')} ton`} />
        <Row label="Navlun" value={money(job.freight)} />
        <Row label="Platform payı" value={`−${money(job.platformFee)}`} />
        <Divider />
        <Row label="Şoföre geçecek" value={money(job.driverPayout)} strong tone="success" />
      </Card>

      <Timeline events={job.events} />
    </View>
  );
}

/** UC-12 ve R9: her adım kim tarafından, ne zaman, fotoğraflı mı. */
function Timeline({ events }: { events: JobEvent[] }) {
  if (events.length === 0) return null;
  return (
    <Card>
      <SectionTitle>İŞİN GEÇMİŞİ</SectionTitle>
      {events.map((event) => (
        <View key={event.id} style={styles.event}>
          <Text style={styles.name}>{JOB_STATUS[event.status]}</Text>
          <Text style={styles.muted}>
            {dateTime(event.at)} · {event.actor === 'driver' ? 'Şoför' : 'İşveren'}
            {event.hasPhoto ? ' · fotoğraflı' : ''}
          </Text>
          {event.note ? <Text style={styles.muted}>{event.note}</Text> : null}
        </View>
      ))}
    </Card>
  );
}

function Contact({ title, party, extra = null }: { title: string; party: Party; extra?: string | null }) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      <Text style={styles.name}>{party.name}</Text>
      {party.contactName ? <Text style={styles.muted}>Yetkili: {party.contactName}</Text> : null}
      {extra ? <Text style={styles.muted}>{extra}</Text> : null}
      <Text selectable style={styles.phone}>
        {phoneText(party.phone)}
      </Text>
    </Card>
  );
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
  event: { gap: 2, paddingVertical: 4 },
});
