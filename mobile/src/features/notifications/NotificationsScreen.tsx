import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { TAB_BAR_SPACE, TabBar, tabsFor } from '@/features/navigation/TabBar';
import { useAuthStore } from '@/stores/authStore';
import { ActionStub, ActionTicket } from '@/ui/ActionTicket';
import { Appear } from '@/ui/Appear';
import { ErrorNote } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { BellIcon, CheckIcon, MessageIcon, PinIcon, StarIcon, TicketIcon, TruckIcon, WalletIcon } from '@/ui/icons';
import { SkeletonList } from '@/ui/Skeleton';
import { Tappable } from '@/ui/Tappable';
import { Text } from '@/ui/Text';
import { colors } from '@/ui/theme';
import { TimelineRow, TimelineSection } from '@/ui/Timeline';

import type { NotificationItem, NotificationKind } from './api';
import { useInbox, useMarkRead, useReadAll } from './api';
import { groupByDay, isWaiting, timeOf } from './inboxModel';
import { notificationTarget } from './targets';

/**
 * FR-16: bildirim kutusu (Yön 1). Üstte seni bekleyen teklif ve puanlama kartları, altında gün gün yolculuk şeridi.
 * Dokunulan bildirim okundu olur ve ilgili ekran açılır.
 */
export function NotificationsScreen() {
  const router = useRouter();
  const inbox = useInbox();
  const markRead = useMarkRead();
  const readAll = useReadAll();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const open = (item: NotificationItem) => {
    if (!item.readAt) markRead.mutate(item.id);
    const target = notificationTarget(item.kind, item.jobId, item.listingId);
    if (target) router.push(target);
  };
  const items = inbox.data?.items ?? [];
  const waiting = items.filter(isWaiting);
  const journey = items.filter((item) => !isWaiting(item));
  const readAllLink = <ReadAllLink unread={inbox.data?.unread ?? 0} onPress={() => readAll.mutate()} />;

  const header = (
    <DarkHero large title="Bildirimler" backLabel="Ana ekrana dön" onBack={back}>
      {waiting.length > 0 ? <WaitingStrip items={waiting} onOpen={open} /> : null}
    </DarkHero>
  );

  return (
    <InboxFrame header={header}>
      <InboxState pending={inbox.isPending} error={inbox.error} empty={inbox.data?.items.length === 0} />
      {journey.length === 0 ? <View style={styles.readAllAlone}>{readAllLink}</View> : null}
      <Journey items={journey} onOpen={open} readAll={readAllLink} />
    </InboxFrame>
  );
}

/** Şoför dışındaki rollerde bildirimler bir sekmedir; o zaman alt sekme çubuğu burada da görünür. */
function InboxFrame({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const isTab = tabsFor(user?.role, user?.status === 'active').some((tab) => tab.href === '/bildirimler');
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

function WaitingStrip({ items, onOpen }: { items: NotificationItem[]; onOpen: (item: NotificationItem) => void }) {
  return (
    <View style={styles.waiting}>
      <Text style={styles.waitingTitle}>
        <Text style={styles.waitingCount}>{items.length}</Text> şey seni bekliyor
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}>
        {items.map((item) => (
          <WaitingCard key={item.id} item={item} onOpen={() => onOpen(item)} />
        ))}
      </ScrollView>
    </View>
  );
}

function WaitingCard({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  const offer = item.kind === 'offerReceived';
  return (
    <ActionTicket
      testID={`waiting-${item.id}`}
      kicker={offer ? 'TEKLİF' : 'PUANLA'}
      actions={[{ label: offer ? 'Teklifi incele' : 'Puanla', primary: true, onPress: onOpen, testID: `notification-${item.id}`, accessibilityLabel: `Okunmamış: ${item.title}` }]}
      stub={offer ? <ActionStub kicker="GELDİ" value={timeOf(item)} /> : <StarIcon size={30} color={colors.accentText} />}>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.cardBody} numberOfLines={2}>
        {item.body}
      </Text>
    </ActionTicket>
  );
}

type JourneyProps = { items: NotificationItem[]; onOpen: (item: NotificationItem) => void; readAll: React.ReactNode };

function Journey({ items, onOpen, readAll }: JourneyProps) {
  let index = 0;
  return (
    <View>
      {groupByDay(items).map((group, g) => (
        <View key={group.key} style={g > 0 && styles.group}>
          <TimelineSection label={group.label} right={g === 0 ? readAll : undefined} />
          {group.items.map((item, i) => (
            <Appear key={item.id} index={index++}>
              <NotificationRow item={item} last={i === group.items.length - 1} onOpen={() => onOpen(item)} />
            </Appear>
          ))}
        </View>
      ))}
    </View>
  );
}

function ReadAllLink({ unread, onPress }: { unread: number; onPress: () => void }) {
  if (unread === 0) return null;
  return (
    <Tappable feedback="fade" accessibilityRole="button" onPress={onPress} style={styles.readAll}>
      <Text style={styles.readAllText}>Tümünü okundu yap ({unread})</Text>
    </Tappable>
  );
}

function InboxState({ pending, error, empty }: { pending: boolean; error: Error | null; empty: boolean }) {
  if (pending) return <SkeletonList count={3} label="Bildirimler yükleniyor" />;
  if (error) return <ErrorNote>{error instanceof ApiError ? error.message : 'Bildirimler yüklenemedi.'}</ErrorNote>;
  return empty ? <EmptyInbox /> : null;
}

function EmptyInbox() {
  return (
    <View style={styles.empty}>
      <BellIcon size={28} color={colors.textMuted} />
      <Text style={styles.muted}>Henüz bildirimin yok. Talep, teklif, teslim ve ödeme haberleri burada görünür.</Text>
    </View>
  );
}

function NotificationRow({ item, last, onOpen }: { item: NotificationItem; last: boolean; onOpen: () => void }) {
  const unread = !item.readAt;
  const Icon = iconOf(item.kind);
  return (
    <TimelineRow
      testID={`notification-${item.id}`}
      accessibilityLabel={unread ? `Okunmamış: ${item.title}` : item.title}
      onPress={onOpen}
      time={timeOf(item)}
      tone={unread ? 'accent' : 'plain'}
      icon={(color) => <Icon size={15} color={color} />}
      title={item.title}
      body={item.body}
      last={last}
    />
  );
}

type IconComponent = typeof BellIcon;

const KIND_ICONS: Partial<Record<NotificationKind, IconComponent>> = {
  listingMatch: PinIcon,
  returnLoadMatch: PinIcon,
  matched: TruckIcon,
  jobProgress: TruckIcon,
  paymentReleased: WalletIcon,
  messageReceived: MessageIcon,
  requestReceived: TicketIcon,
  offerReceived: TicketIcon,
  ratingDue: StarIcon,
  accountReviewed: CheckIcon,
};

const iconOf = (kind: NotificationKind): IconComponent => KIND_ICONS[kind] ?? BellIcon;

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabSpace: { height: TAB_BAR_SPACE },
  waiting: { marginTop: 4, gap: 12 },
  waitingTitle: { fontSize: 17, fontWeight: '700', color: colors.inkText },
  waitingCount: { fontSize: 22, fontWeight: '800', color: colors.accent },
  strip: { marginHorizontal: -20 },
  stripContent: { paddingHorizontal: 20, gap: 12 },
  cardTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  cardBody: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  group: { marginTop: 8 },
  empty: { marginTop: 32, alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  muted: { fontSize: 15, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
  readAll: { minHeight: 44, justifyContent: 'center' },
  readAllAlone: { alignItems: 'flex-end' },
  readAllText: { fontSize: 13, fontWeight: '700', color: colors.link },
});
