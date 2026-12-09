import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { cityCode, upper, weekSummary, whenText } from '@/features/home/homeModel';
import { km, longDayLabel, money } from '@/features/listings/format';
import { cargoLabel } from '@/features/listings/listingModel';
import { TAB_BAR_SPACE, TabBar } from '@/features/navigation/TabBar';
import { StatusShade } from '@/ui/StatusShade';
import { ErrorNote } from '@/ui/components';
import { TicketCard } from '@/ui/TicketCard';
import { colors, radius, shadow } from '@/ui/theme';

import type { Job, MyRequest } from './api';
import { JOB_STATUS, REQUEST_STATUS, remainingText } from './matchingModel';
import { useMyJobs, useMyRequests } from './useMatching';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

type Group = 'active' | 'waiting' | 'past';

const GROUP_TITLES: Record<Group, string> = { active: 'Süren işler', waiting: 'Yanıt bekleyenler', past: 'Geçmiş' };

/** Süren iş: onaylanmış ve işi henüz tamamlanmamış ya da iptal edilmemiş talep. */
export function groupOf(request: MyRequest, job: Job | undefined): Group {
  if (request.status === 'pending' || request.status === 'superseded') return 'waiting';
  if (request.jobId && (!job || (job.status !== 'completed' && job.status !== 'cancelled'))) return 'active';
  return 'past';
}

/** Şoförün talepleri ve onaylanmış işleri (UC-04); üstte bu haftanın kazancı ve tamamlanan işler. */
export function MyRequestsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mine = useMyRequests();
  const jobs = useMyJobs();
  const open = (request: MyRequest) =>
    request.jobId
      ? router.push({ pathname: '/is/[id]', params: { id: request.jobId } })
      : router.push({ pathname: '/pazar/[id]', params: { id: request.listingId } });

  const now = new Date();
  const day = longDayLabel(now);
  const week = weekSummary(jobs.data, now);
  const jobOf = (request: MyRequest) => jobs.data?.find((j) => j.id === request.jobId);
  const groups: Record<Group, MyRequest[]> = { active: [], waiting: [], past: [] };
  for (const request of mine.data ?? []) groups[groupOf(request, jobOf(request))].push(request);

  return (
    <View style={styles.root}>
      <ScrollView testID="screen-scroll" contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16 }]} showsVerticalScrollIndicator={false}>
        <Text style={styles.date}>
          {day.day} {day.month}, {day.dow}
        </Text>
        <Text accessibilityRole="header" style={styles.title}>
          Taleplerim
        </Text>

        <View style={styles.stats}>
          <Stat label="Bu hafta kazanç" value={money(week.earnings)} />
          <Stat label="Tamamlanan iş" value={String(week.completed)} />
        </View>

        {mine.isPending ? (
          <View style={styles.top}>
            <SkeletonList count={3} label="Talepler yükleniyor" />
          </View>
        ) : null}
        {mine.error ? <ErrorNote>{mine.error instanceof ApiError ? mine.error.message : 'Talepler yüklenemedi.'}</ErrorNote> : null}
        {mine.data?.length === 0 ? <Text style={[styles.muted, styles.top]}>Henüz bir ilana talep göndermedin. Yük pazarında bir ilan açıp “İşi al”a dokun.</Text> : null}

        {(['active', 'waiting', 'past'] as const).map((group) =>
          groups[group].length > 0 ? (
            <View key={group} style={styles.group}>
              <Text style={styles.groupTitle}>
                {upper(GROUP_TITLES[group])} · {groups[group].length}
              </Text>
              {groups[group].map((request, i) => (
                <Appear key={request.id} index={i}>
                  <RequestTicket request={request} job={jobOf(request)} group={group} now={now} onOpen={() => open(request)} />
                </Appear>
              ))}
            </View>
          ) : null,
        )}
      </ScrollView>
      <StatusShade />
      <TabBar active="/taleplerim" />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function noteOf(request: MyRequest): string {
  if (request.status === 'pending' && request.direction === 'shipperOffer') return `İşverenden teklif · ${remainingText(request.expiresAt)} · yanıtlamak için dokun`;
  if (request.status === 'pending') return remainingText(request.expiresAt);
  if (request.status === 'superseded') return 'İlan değişti; yeni koşullara bakıp yeniden gönderebilirsin.';
  return request.jobId ? 'İşi açmak için dokun' : '';
}

type TicketProps = { request: MyRequest; job: Job | undefined; group: Group; now: Date; onOpen: () => void };

/** Süren iş koyu bilet, işverenden gelen bekleyen teklif sarı koçanlı, diğerleri düz. */
function toneOf(request: MyRequest, group: Group): 'dark' | 'highlight' | 'plain' {
  if (group === 'active') return 'dark';
  return request.direction === 'shipperOffer' && request.status === 'pending' ? 'highlight' : 'plain';
}

function statusOf(request: MyRequest, job: Job | undefined, group: Group): string {
  if (job && group === 'active') return upper(JOB_STATUS[job.status]);
  return REQUEST_STATUS[request.status].label;
}

function perKmOf(request: MyRequest): string | undefined {
  const distance = request.route.distanceKm;
  return distance > 0 ? `${money(Math.round(request.driverPayout / distance))}/km` : undefined;
}

function RequestTicket({ request, job, group, now, onOpen }: TicketProps) {
  const route = request.route;
  const note = noteOf(request);
  const dark = group === 'active';
  return (
    <TicketCard
      accessibilityLabel={`${route.pickupProvince} → ${route.deliveryProvince}`}
      onPress={onOpen}
      tone={toneOf(request, group)}
      dimmed={group === 'past'}
      note={statusOf(request, job, group)}
      when={whenText(route.pickupFrom, now)}
      from={{ code: cityCode(route.pickupProvince), place: route.pickupDistrict }}
      to={{ code: cityCode(route.deliveryProvince), place: route.deliveryDistrict }}
      middle={km(route.distanceKm)}
      line={`${cargoLabel(request.cargoType)} · ${String(request.weightTons).replace('.', ',')} t`}
      stub={{ kicker: 'ŞOFÖRE', amount: money(request.driverPayout), sub: perKmOf(request) }}>
      <Text style={[styles.company, dark && styles.companyDark]} numberOfLines={1}>
        {request.companyName}
      </Text>
      {note ? <Text style={[styles.note, dark && styles.noteDark]}>{note}</Text> : null}
    </TicketCard>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE },
  date: { fontSize: 15, color: colors.textMuted },
  title: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1.4, color: colors.text },
  stats: { marginTop: 18, flexDirection: 'row', gap: 12 },
  stat: { flex: 1, padding: 16, gap: 4, borderRadius: radius.sheet - 6, backgroundColor: colors.surface, ...shadow },
  statLabel: { fontSize: 14, color: colors.textMuted },
  statValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  top: { marginTop: 24 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  group: { marginTop: 24, gap: 12 },
  groupTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textSecondary },
  company: { fontSize: 12, color: colors.textMuted },
  companyDark: { color: colors.inkMuted },
  note: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  noteDark: { color: colors.inkMuted },
});
