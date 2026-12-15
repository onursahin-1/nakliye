import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import type { Job } from '@/features/matching/api';
import { useMyJobs } from '@/features/matching/useMatching';
import { TAB_BAR_SPACE, TabBar, tabsFor } from '@/features/navigation/TabBar';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { BellIcon, ChevronRightIcon } from '@/ui/icons';
import { TicketCard } from '@/ui/TicketCard';
import { colors, radius, shadow } from '@/ui/theme';

import type { NotificationItem } from './api';
import { useInbox, useMarkRead, useReadAll } from './api';
import {
  asksForRating,
  canReply,
  groupByJob,
  itemsOf,
  jobCodes,
  jobLine,
  jobStub,
  marketTeaser,
  TAB_LABELS,
  timeText,
  unreadOf,
  type InboxTab,
} from './inboxModel';
import { notificationTarget } from './targets';
import { Tappable } from '@/ui/Tappable';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

const TABS: InboxTab[] = ['jobs', 'market', 'account'];

/** Pazardan gelen ilanların "İşlerim" altındaki şeritte en fazla bu kadarı gösterilir. */
const TEASER_LIMIT = 5;

type Role = 'driver' | 'shipper';

/**
 * FR-16: bildirim kutusu (tasarım: Bildirimler). Koyu başlıkta okunmamış sayısı ve üç sekme; "İşlerim"de aynı işin
 * bildirimleri bir bilet kartta toplanır. Dokunulan bildirim okundu olur ve ilgili ekran açılır.
 */
export function NotificationsScreen() {
  const router = useRouter();
  const inbox = useInbox();
  const markRead = useMarkRead();
  const readAll = useReadAll();
  const role: Role = useAuthStore((state) => (state.user?.role === 'shipper' ? 'shipper' : 'driver'));
  const [tab, setTab] = useState<InboxTab>('jobs');
  const items = inbox.data?.items ?? [];
  const unread = inbox.data?.unread ?? 0;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const read = (list: NotificationItem[]) => list.filter((item) => !item.readAt).forEach((item) => markRead.mutate(item.id));
  const open = (item: NotificationItem) => {
    read([item]);
    const target = notificationTarget(item.kind, item.jobId, item.listingId);
    if (target) router.push(target);
  };

  const pill = unread > 0 ? ({ label: `${unread} yeni`, tone: 'accent' } as const) : null;
  const header = (
    <DarkHero backLabel="Geri dön" onBack={back} title="Bildirimler" large pill={pill}>
      <Tabs items={items} tab={tab} onPick={setTab} />
    </DarkHero>
  );

  return (
    <InboxFrame header={header}>
      <InboxState pending={inbox.isPending} error={inbox.error} empty={inbox.data?.items.length === 0} />
      {unread > 0 ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={() => readAll.mutate()} style={styles.readAll}>
          <Text style={styles.readAllText}>Tümünü okundu yap ({unread})</Text>
        </Tappable>
      ) : null}
      {items.length > 0 ? <TabContent tab={tab} items={items} role={role} onOpen={open} onRead={read} onTab={setTab} /> : null}
    </InboxFrame>
  );
}

function InboxState({ pending, error, empty }: { pending: boolean; error: Error | null; empty: boolean }) {
  if (pending) return <SkeletonList count={3} label="Bildirimler yükleniyor" />;
  if (error) return <ErrorNote>{error instanceof ApiError ? error.message : 'Bildirimler yüklenemedi.'}</ErrorNote>;
  return empty ? <EmptyInbox /> : null;
}

/** Şoför dışındaki rollerde bildirimler bir sekmedir; o zaman alt sekme çubuğu burada da görünür. */
function InboxFrame({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const isTab = tabsFor(user?.role, user?.status === 'active').some((t) => t.href === '/bildirimler');
  if (!isTab) {
    return (
      <WizardLayout header={header} page={0}>
        {children}
      </WizardLayout>
    );
  }
  return (
    <View style={styles.root}>
      <WizardLayout header={header} page={0}>
        {children}
        <View style={styles.tabSpace} />
      </WizardLayout>
      <TabBar active="/bildirimler" />
    </View>
  );
}

function Tabs({ items, tab, onPick }: { items: NotificationItem[]; tab: InboxTab; onPick: (tab: InboxTab) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {TABS.map((t) => {
        const count = unreadOf(items, t);
        const label = count > 0 ? `${TAB_LABELS[t]} · ${count}` : TAB_LABELS[t];
        const on = t === tab;
        return (
          <Tappable
            key={t}
            feedback="fade"
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={count > 0 ? `${TAB_LABELS[t]}, ${count} okunmamış` : TAB_LABELS[t]}
            onPress={() => onPick(t)}
            style={styles.tab}>
            <Text style={[styles.tabText, on && styles.tabTextOn]}>{label}</Text>
            <View style={[styles.tabLine, on && styles.tabLineOn]} />
          </Tappable>
        );
      })}
    </View>
  );
}

type ContentProps = {
  tab: InboxTab;
  items: NotificationItem[];
  role: Role;
  onOpen: (item: NotificationItem) => void;
  onRead: (items: NotificationItem[]) => void;
  onTab: (tab: InboxTab) => void;
};

function TabContent({ tab, items, role, onOpen, onRead, onTab }: ContentProps) {
  const shown = itemsOf(items, tab);
  if (tab === 'market') {
    return (
      <View style={styles.list}>
        {shown.length === 0 ? <Text style={styles.muted}>Sana uyan yeni ilan olunca burada görünür.</Text> : null}
        {shown.map((item, i) => (
          <Appear key={item.id} index={i}>
            <MarketCard item={item} wide onOpen={() => onOpen(item)} />
          </Appear>
        ))}
      </View>
    );
  }
  if (tab === 'account') {
    return (
      <View style={styles.list}>
        {shown.length === 0 ? <Text style={styles.muted}>Hesabınla ilgili bildirim yok.</Text> : null}
        {shown.map((item, i) => (
          <Appear key={item.id} index={i}>
            <SingleCard item={item} onOpen={() => onOpen(item)} />
          </Appear>
        ))}
      </View>
    );
  }
  return <JobsTab items={shown} market={itemsOf(items, 'market')} role={role} onOpen={onOpen} onRead={onRead} onTab={onTab} />;
}

type JobsTabProps = Omit<ContentProps, 'tab' | 'items'> & { items: NotificationItem[]; market: NotificationItem[] };

function JobsTab({ items, market, role, onOpen, onRead, onTab }: JobsTabProps) {
  const jobs = useMyJobs(items.some((item) => item.jobId));
  const jobById = new Map((jobs.data ?? []).map((job) => [job.id, job]));
  const entries = groupByJob(items);
  return (
    <>
      <View style={styles.list}>
        {entries.length === 0 ? <Text style={styles.muted}>Talep, teklif, iş ve ödeme haberlerin burada görünür.</Text> : null}
        {entries.map((entry, i) => (
          <Appear key={entry.type === 'job' ? `job-${entry.jobId}` : entry.item.id} index={i}>
            {entry.type === 'job' ? (
              <JobCard jobId={entry.jobId} job={jobById.get(entry.jobId) ?? null} items={entry.items} role={role} onOpen={onOpen} onRead={onRead} />
            ) : (
              <SingleCard item={entry.item} onOpen={() => onOpen(entry.item)} />
            )}
          </Appear>
        ))}
      </View>
      {market.length > 0 ? <MarketStrip items={market} onOpen={onOpen} onMore={() => onTab('market')} /> : null}
    </>
  );
}

type JobCardProps = {
  jobId: string;
  /** İş listesi gelmediyse (ağ, eski iş) bilet başlığı olmadan yalnızca bildirimler gösterilir. */
  job: Job | null;
  items: NotificationItem[];
  role: Role;
  onOpen: (item: NotificationItem) => void;
  onRead: (items: NotificationItem[]) => void;
};

function JobCard({ jobId, job, items, role, onOpen, onRead }: JobCardProps) {
  const router = useRouter();
  const go = (pathname: '/is/[id]' | '/mesajlar/[id]', params: Record<string, string> = {}) => {
    onRead(items);
    router.push({ pathname, params: { id: jobId, ...params } });
  };
  return (
    <View style={styles.card}>
      {job ? <JobTicket job={job} role={role} /> : null}
      <View style={styles.rows}>
        {items.map((item) => (
          <Row key={item.id} item={item} onOpen={() => onOpen(item)} />
        ))}
      </View>
      {job && asksForRating(job, items) ? (
        <RateStrip label={role === 'driver' ? 'İşvereni puanla' : 'Şoförü puanla'} onRate={(stars) => go('/is/[id]', { puan: String(stars) })} />
      ) : (
        <View style={styles.actions}>
          {!job || canReply(job) ? (
            <Tappable accessibilityRole="button" accessibilityLabel="Yanıtla" onPress={() => go('/mesajlar/[id]')} style={[styles.action, styles.actionLight]}>
              <Text style={styles.actionLightText}>↩ Yanıtla</Text>
            </Tappable>
          ) : null}
          <Tappable accessibilityRole="button" accessibilityLabel="İşe git" onPress={() => go('/is/[id]')} style={[styles.action, styles.actionDark]}>
            <Text style={styles.actionDarkText}>İşe git</Text>
          </Tappable>
        </View>
      )}
    </View>
  );
}

function JobTicket({ job, role }: { job: Job; role: Role }) {
  const codes = jobCodes(job);
  const stub = jobStub(job, role);
  // "Yarın 08:00" iki satıra bölünür: gün üstte küçük, saat büyük.
  const split = stub.value.lastIndexOf(' ');
  const timed = stub.tone === 'accent' && /\d{2}:\d{2}$/.test(stub.value);
  return (
    <TicketCard
      square
      accessibilityLabel={`${job.pickup.province} → ${job.delivery.province}, ${stub.kicker.toLowerCase()} ${stub.value}`}
      from={{ code: codes.from, place: job.pickup.district }}
      to={{ code: codes.to, place: job.delivery.district }}
      line={jobLine(job, role)}
      tone={stub.tone === 'success' ? 'success' : stub.tone === 'accent' ? 'highlight' : 'plain'}
      stub={timed ? { kicker: stub.kicker, sub: stub.value.slice(0, split), amount: stub.value.slice(split + 1) } : { kicker: stub.kicker, amount: stub.value }}
    />
  );
}

function Row({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  const unread = !item.readAt;
  return (
    <Tappable
      testID={`notification-${item.id}`}
      feedback="fade"
      accessibilityRole="button"
      accessibilityLabel={unread ? `Okunmamış: ${item.title}` : item.title}
      onPress={onOpen}
      style={styles.row}>
      <View style={[styles.dot, unread && styles.dotOn]} />
      <View style={styles.flex}>
        <View style={styles.rowTop}>
          <Text style={[styles.title, styles.flex]}>{item.title}</Text>
          <Text style={styles.time}>{timeText(item.createdAt)}</Text>
        </View>
        <Text style={styles.body}>{item.body}</Text>
      </View>
    </Tappable>
  );
}

function RateStrip({ label, onRate }: { label: string; onRate: (stars: number) => void }) {
  return (
    <View style={styles.rate}>
      <Text style={styles.rateText}>{label}</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((stars) => (
          <Tappable key={stars} feedback="fade" accessibilityRole="button" accessibilityLabel={`${stars} yıldız ver`} onPress={() => onRate(stars)} hitSlop={5} style={styles.star}>
            <Text style={styles.starText}>★</Text>
          </Tappable>
        ))}
      </View>
    </View>
  );
}

/** İşi olmayan bildirim (talep, teklif, hesap): tek satırlık kart. */
function SingleCard({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  const unread = !item.readAt;
  return (
    <Tappable
      testID={`notification-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Okunmamış: ${item.title}` : item.title}
      onPress={onOpen}
      style={[styles.card, styles.single]}>
      <View style={[styles.dot, unread && styles.dotOn]} />
      <View style={styles.flex}>
        <View style={styles.rowTop}>
          <Text style={[styles.title, styles.flex]}>{item.title}</Text>
          <Text style={styles.time}>{timeText(item.createdAt)}</Text>
        </View>
        <Text style={styles.body}>{item.body}</Text>
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Tappable>
  );
}

function MarketStrip({ items, onOpen, onMore }: { items: NotificationItem[]; onOpen: (item: NotificationItem) => void; onMore: () => void }) {
  return (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <Text style={styles.section}>PAZARDAN · SANA UYAN</Text>
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel="Pazar bildirimlerinin hepsi" onPress={onMore} hitSlop={12}>
          <Text style={styles.more}>Pazar · {items.length} ›</Text>
        </Tappable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripRow}>
        {items.slice(0, TEASER_LIMIT).map((item) => (
          <MarketCard key={item.id} item={item} onOpen={() => onOpen(item)} />
        ))}
      </ScrollView>
    </View>
  );
}

function MarketCard({ item, wide = false, onOpen }: { item: NotificationItem; wide?: boolean; onOpen: () => void }) {
  const teaser = marketTeaser(item);
  const unread = !item.readAt;
  return (
    <Tappable
      testID={`notification-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Okunmamış: ${item.title}` : item.title}
      onPress={onOpen}
      style={[styles.teaser, wide && styles.teaserWide, unread && styles.teaserUnread]}>
      <Text style={styles.time}>{timeText(item.createdAt)}</Text>
      {teaser ? (
        <Text style={styles.teaserRoute}>
          {teaser.from} → {teaser.to}
        </Text>
      ) : (
        <Text style={styles.title}>{item.title}</Text>
      )}
      {teaser?.price ? <Text style={styles.teaserPrice}>{teaser.price}</Text> : null}
      {wide ? <Text style={styles.body}>{item.body}</Text> : null}
    </Tappable>
  );
}

function EmptyInbox() {
  return (
    <View style={styles.empty}>
      <BellIcon size={28} color={colors.textMuted} />
      <Text style={styles.emptyText}>Henüz bildirimin yok. Talep, teklif, teslim ve ödeme haberleri burada görünür.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabSpace: { height: TAB_BAR_SPACE },
  flex: { flex: 1 },
  tabs: { marginTop: 4, flexDirection: 'row', gap: 22, borderBottomWidth: 1, borderBottomColor: colors.inkRaised },
  tab: { minHeight: 44, justifyContent: 'flex-end' },
  tabText: { fontSize: 17, fontWeight: '700', color: colors.inkMuted, paddingBottom: 8 },
  tabTextOn: { color: colors.inkText },
  tabLine: { height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  tabLineOn: { backgroundColor: colors.accent },
  readAll: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', marginTop: -10 },
  readAllText: { fontSize: 14, fontWeight: '600', color: colors.link },
  list: { gap: 14 },
  muted: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  card: { borderRadius: radius.sheet - 4, backgroundColor: colors.surface, overflow: 'hidden', ...shadow },
  rows: { borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: colors.border, paddingHorizontal: 16, paddingTop: 6 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 8, minHeight: 44 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  dot: { marginTop: 7, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accent },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  time: { fontSize: 13, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: 10, padding: 16, paddingTop: 8 },
  action: { flex: 1, minHeight: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  actionLight: { backgroundColor: colors.background },
  actionLightText: { fontSize: 16, fontWeight: '700', color: colors.text },
  actionDark: { backgroundColor: colors.ink },
  actionDarkText: { fontSize: 16, fontWeight: '700', color: colors.inkText },
  rate: { margin: 16, marginTop: 8, paddingLeft: 14, paddingRight: 6, minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, backgroundColor: colors.background },
  rateText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  stars: { flexDirection: 'row' },
  star: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 24, color: colors.disabledStrong },
  single: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  strip: { marginTop: 26 },
  stripHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  section: { fontSize: 13, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  more: { fontSize: 15, fontWeight: '700', color: colors.link },
  stripRow: { gap: 10, paddingRight: 20 },
  teaser: { width: 176, gap: 2, padding: 14, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  teaserWide: { width: undefined },
  teaserUnread: { borderColor: colors.accent },
  teaserRoute: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  teaserPrice: { fontSize: 15, fontWeight: '700', color: colors.link },
  empty: { marginTop: 16, alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  emptyText: { fontSize: 15, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
});
