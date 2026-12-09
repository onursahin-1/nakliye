import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { FormLayout, TopBar } from '@/features/listings/ListingUi';
import { TAB_BAR_SPACE, TabBar, tabsFor } from '@/features/navigation/TabBar';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { BellIcon, ChevronRightIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { NotificationItem } from './api';
import { useInbox, useMarkRead, useReadAll } from './api';
import { notificationTarget } from './targets';
import { Tappable } from '@/ui/Tappable';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

/** FR-16: bildirim kutusu. Dokunulan bildirim okundu olur ve ilgili ekran açılır. */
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
  const unread = inbox.data?.unread ?? 0;

  return (
    <InboxFrame>
      <TopBar title="Bildirimler" backLabel="Ana ekrana dön" onBack={back} />
      {inbox.isPending ? (
        <View style={styles.top}>
          <SkeletonList count={3} label="Bildirimler yükleniyor" />
        </View>
      ) : null}
      {inbox.error ? <ErrorNote>{inbox.error instanceof ApiError ? inbox.error.message : 'Bildirimler yüklenemedi.'}</ErrorNote> : null}
      {inbox.data?.items.length === 0 ? <EmptyInbox /> : null}
      {unread > 0 ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={() => readAll.mutate()} style={styles.readAll}>
          <Text style={styles.readAllText}>Tümünü okundu yap ({unread})</Text>
        </Tappable>
      ) : null}
      <View style={styles.list}>
        {inbox.data?.items.map((item, i) => (
          <Appear key={item.id} index={i}>
            <NotificationRow item={item} onOpen={() => open(item)} />
          </Appear>
        ))}
      </View>
    </InboxFrame>
  );
}

/** Şoför dışındaki rollerde bildirimler bir sekmedir; o zaman alt sekme çubuğu burada da görünür. */
function InboxFrame({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const isTab = tabsFor(user?.role, user?.status === 'active').some((tab) => tab.href === '/bildirimler');
  if (!isTab) return <FormLayout>{children}</FormLayout>;
  return (
    <View style={styles.root}>
      <FormLayout>
        {children}
        <View style={styles.tabSpace} />
      </FormLayout>
      <TabBar active="/bildirimler" />
    </View>
  );
}

function EmptyInbox() {
  return (
    <View style={styles.empty}>
      <BellIcon size={28} color={colors.textMuted} />
      <Text style={styles.muted}>Henüz bildirimin yok. Talep, teklif, teslim ve ödeme haberleri burada görünür.</Text>
    </View>
  );
}

function NotificationRow({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  const unread = !item.readAt;
  return (
    <Tappable
      testID={`notification-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Okunmamış: ${item.title}` : item.title}
      onPress={onOpen}
      style={[styles.card, unread && styles.cardUnread]}>
      <View style={[styles.dot, unread && styles.dotOn]} />
      <View style={styles.flex}>
        <Text style={[styles.title, unread && styles.titleUnread]}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>
        <Text style={styles.time}>{dateTime(item.createdAt)}</Text>
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabSpace: { height: TAB_BAR_SPACE },
  top: { marginTop: 24 },
  list: { marginTop: 12, gap: 10 },
  empty: { marginTop: 32, alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  muted: { fontSize: 15, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
  readAll: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  readAllText: { fontSize: 14, fontWeight: '600', color: colors.link },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardUnread: { borderColor: colors.accent },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'transparent' },
  dotOn: { backgroundColor: colors.accent },
  flex: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: '500', color: colors.text },
  titleUnread: { fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  time: { fontSize: 12, color: colors.textMuted },
});
