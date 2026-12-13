import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import type { UserInfo } from '@/features/auth/api';
import { authApi } from '@/features/auth/api';
import { ShipperListings } from '@/features/listings/ShipperListings';
import { useMyListings } from '@/features/listings/useListings';
import type { MarketListing } from '@/features/market/api';
import type { DateRange } from '@/features/market/searchModel';
import { useMyJobs } from '@/features/matching/useMatching';
import { TAB_BAR_SPACE, TabBar } from '@/features/navigation/TabBar';
import { StatusShade } from '@/ui/StatusShade';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { useAuthStore, withAccessToken } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { MapIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import { ActiveJobCard } from './ActiveJobCard';
import { activeJobOf, firstName, initials } from './homeModel';
import { NearCard } from './NearCard';
import { HOME_RADIUS_KM, useNearbyLoads } from './useNearby';
import { Tappable } from '@/ui/Tappable';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

export const ROLE_LABELS: Record<UserInfo['role'], string> = {
  driver: 'Şoför',
  shipper: 'İşveren',
  admin: 'Yönetici',
};

export type AccountStage = 'notSubmitted' | 'review' | 'rejected' | 'active' | 'suspended';

type StageText = { title: string; body: string; action?: { label: string; href: '/belgeler' | '/basvuru' } };

export const STAGE_TEXT: Record<AccountStage, StageText> = {
  notSubmitted: {
    title: 'Belgelerini tamamla',
    body: 'Belgelerin onaylanınca iş alabilirsin. Bu sırada ilanlara göz atabilirsin.',
    action: { label: 'Belgelerini yükle', href: '/belgeler' },
  },
  review: {
    title: 'Belgelerin inceleniyor',
    body: 'Onaylanana kadar ilanlara göz atabilirsin ama iş alamazsın.',
    action: { label: 'Başvuru durumunu gör', href: '/basvuru' },
  },
  rejected: {
    title: 'Bir belgen düzeltilmeli',
    body: 'Reddedilen belgeyi yeniden yükleyip başvurunu tekrar gönderebilirsin.',
    action: { label: 'Başvuru durumunu gör', href: '/basvuru' },
  },
  active: { title: 'Hesabın aktif', body: 'İlanlara göz atabilir ve iş alabilirsin.' },
  suspended: { title: 'Hesabın askıya alındı', body: 'Destek ekibiyle iletişime geç.' },
};

export function stageOf(user: UserInfo): AccountStage {
  if (user.status === 'pendingApproval') return user.submittedAt ? 'review' : 'notSubmitted';
  return user.status;
}

const RANGE_TABS: { value: DateRange; label: string }[] = [
  { value: 'today', label: 'Bugün' },
  { value: 'tomorrow', label: 'Yarın' },
  { value: 'week', label: 'Hafta' },
];

/** Ana ekranda gösterilen en fazla ilan; fazlası "Tümünü gör" ile yük pazarında. */
const NEAR_LIMIT = 5;

/**
 * Giriş sonrası ana ekran (tasarım: sarı başlık, koyu aktif iş kartı, "Sana yakın" listesi, alt sekme çubuğu).
 * Onaylı şoförde konumu çevresindeki ilanlar; işverende ilanları (UC-02); onay bekleyen hesapta yapılacak adım.
 */
export function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<DateRange>('week');
  const home = useHomeData(range);
  const user = home.user;
  if (!user) return null;

  const job = activeJobOf(home.jobs.data);
  const driver = user.role === 'driver';
  const near = home.near;
  const openListing = (listing: MarketListing) =>
    router.push({
      pathname: '/pazar/[id]',
      params: { id: listing.id, originLat: String(near.origin?.latitude ?? ''), originLng: String(near.origin?.longitude ?? '') },
    });

  return (
    <View style={styles.root}>
      <ScrollView
        testID="screen-scroll"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={home.refreshing} onRefresh={home.refresh} tintColor={colors.ink} progressViewOffset={insets.top} />}>
        <View style={[styles.hero, { paddingTop: insets.top + 16 }, job && styles.heroWithCard]}>
          <Waves />
          <TopRow user={user} onInbox={() => router.push('/bildirimler')} onAccount={() => router.push('/hesap')} />
          <Hero user={user} stage={stageOf(user)} near={near} listingCount={home.published} onGo={(href) => router.push(href)} onMap={() => router.push(marketHref(range, 'map'))} />
        </View>

        {job ? (
          <View style={styles.jobWrap}>
            <ActiveJobCard job={job} role={driver ? 'driver' : 'shipper'} onOpen={() => router.push({ pathname: '/is/[id]', params: { id: job.id } })} />
          </View>
        ) : null}

        <View style={styles.body}>
          {home.searching ? (
            <Nearby near={near} range={range} onRange={setRange} onOpen={openListing} onAll={() => router.push(marketHref(range))} onPreferences={() => router.push('/tercihler')} />
          ) : null}
          {user.role === 'shipper' ? <ShipperListings user={user} onNew={() => router.push('/yeni-ilan')} onOpen={(id) => router.push({ pathname: '/ilan/[id]', params: { id } })} /> : null}
        </View>
      </ScrollView>
      <StatusShade color={colors.accent} />
      <TabBar active="/" />
    </View>
  );
}

/**
 * Ana ekranın verisi: güncel kullanıcı (yönetici panelindeki onay buraya yansır), işler, işverenin ilanları
 * ve onaylı şoförün yakınındaki ilanlar. Kayıt yeni bittiyse belge ekranına geçilir (Kayıt 4/4).
 */
function useHomeData(range: DateRange) {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const justRegistered = useAuthStore((state) => state.justRegistered);
  const setJustRegistered = useAuthStore((state) => state.setJustRegistered);
  const router = useRouter();

  useEffect(() => {
    if (!justRegistered) return;
    setJustRegistered(false);
    router.push('/belgeler');
  }, [justRegistered, setJustRegistered, router]);

  const me = useQuery({ queryKey: ['me'], queryFn: () => withAccessToken(authApi.me) });
  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  const active = user?.status === 'active';
  const role = user?.role;
  const searching = active && role === 'driver';
  const jobs = useMyJobs(active && role !== 'admin');
  const listings = useMyListings(active && role === 'shipper');
  const near = useNearbyLoads(searching, range);

  const refresh = () => {
    void me.refetch();
    if (active) void jobs.refetch();
    if (searching && near.origin) void near.results.refetch();
  };
  return {
    user,
    jobs,
    near,
    searching,
    published: listings.data?.filter((l) => l.status === 'published').length,
    refreshing: me.isRefetching || jobs.isRefetching || near.results.isRefetching,
    refresh,
  };
}

function TopRow({ user, onInbox, onAccount }: { user: UserInfo; onInbox: () => void; onAccount: () => void }) {
  const name = firstName(user.fullName);
  return (
    <View style={styles.topRow}>
      <Text style={styles.greeting} numberOfLines={1}>
        {name ? 'Hoş geldin, ' : 'Hoş geldin'}
        {name ? <Text style={styles.greetingName}>{name}</Text> : null}
      </Text>
      <View style={styles.bell}>
        <NotificationBell onOpen={onInbox} />
      </View>
      <Tappable accessibilityRole="button" accessibilityLabel="Hesap bilgilerim" onPress={onAccount} style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(user.fullName, ROLE_LABELS[user.role])}</Text>
      </Tappable>
    </View>
  );
}

type Near = ReturnType<typeof useNearbyLoads>;

type HeroProps = {
  user: UserInfo;
  stage: AccountStage;
  near: Near;
  listingCount: number | undefined;
  onGo: (href: '/belgeler' | '/basvuru' | '/pazar') => void;
  onMap: () => void;
};

/** Yük panosu ana ekrandaki aramayla (100 km, seçili gün) açılır; böylece sayı ile liste aynı olur. */
function marketHref(range: DateRange, view: 'list' | 'map' = 'list') {
  return { pathname: '/pazar' as const, params: { view, radius: String(HOME_RADIUS_KM), range } };
}

/** Sarı başlığın büyük satırı: şoförde yakındaki ilan sayısı, işverende yayındaki ilanlar, onay bekleyende yapılacak adım. */
function Hero({ user, stage, near, listingCount, onGo, onMap }: HeroProps) {
  if (stage !== 'active') {
    const text = STAGE_TEXT[stage];
    return (
      <View testID="account-status">
        <Text accessibilityRole="header" style={styles.title}>
          {text.title}
        </Text>
        <Text style={styles.lead}>{text.body}</Text>
        {text.action ? <DarkPill label={text.action.label} onPress={() => onGo(text.action!.href)} /> : null}
      </View>
    );
  }
  if (user.role === 'driver') {
    const items = near.results.data?.items;
    const title = items ? `${items.length} yeni yük` : 'Yakındaki yükler';
    const where = near.origin
      ? `${near.origin.province} · ${HOME_RADIUS_KM} km içinde`
      : near.start.status === 'denied'
        ? 'Konum izni yok'
        : 'Konumun alınıyor…';
    return (
      <View>
        <Text accessibilityRole="header" style={[styles.title, title.length > 14 && styles.titleLong]}>
          {title}
        </Text>
        <View style={styles.heroFoot}>
          <Text style={styles.where} numberOfLines={1}>
            {where}
          </Text>
          <DarkPill label="Haritada gör" icon onPress={onMap} />
        </View>
      </View>
    );
  }
  return (
    <View>
      <Text accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
        {listingCount === undefined ? 'İlanların' : `${listingCount} ilan yayında`}
      </Text>
      <Text style={styles.lead}>Gelen talepleri ve süren işlerini buradan izle.</Text>
    </View>
  );
}

function DarkPill({ label, onPress, icon = false }: { label: string; onPress: () => void; icon?: boolean }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.pill}>
      {icon ? <MapIcon size={20} color={colors.inkText} /> : null}
      <Text style={styles.pillText}>{label}</Text>
    </Tappable>
  );
}

type NearbyProps = {
  near: Near;
  range: DateRange;
  onRange: (range: DateRange) => void;
  onOpen: (listing: MarketListing) => void;
  onAll: () => void;
  onPreferences: () => void;
};

type NearState = 'locating' | 'denied' | 'loading' | 'error' | 'profile' | 'empty' | 'found';

function nearState({ start, results }: Near): NearState {
  if (start.status !== 'ready') return start.status;
  if (results.isPending) return 'loading';
  if (results.error || !results.data) return 'error';
  if (!results.data.profileReady) return 'profile';
  return results.data.items.length === 0 ? 'empty' : 'found';
}

/** "Sana yakın": tarih aralığı seçimi ve en yakın ilanlar. */
function Nearby(props: NearbyProps) {
  return (
    <View>
      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={styles.section}>
          Sana yakın
        </Text>
        <RangeTabs range={props.range} onRange={props.onRange} />
      </View>
      <NearbyContent {...props} />
    </View>
  );
}

function NearbyContent({ near, onOpen, onAll, onPreferences }: NearbyProps) {
  switch (nearState(near)) {
    case 'locating':
      return <Loading text="Konumun alınıyor…" />;
    case 'denied':
      return <Note title="Konum izni yok" text="Yakınındaki ilanları görmek için konum iznini aç ya da aramada bir il seç." action="Aramayı aç" onAction={onAll} />;
    case 'loading':
      return <Loading text="İlanlar aranıyor…" />;
    case 'error':
      return <ErrorNote>{errorText(near.results.error)}</ErrorNote>;
    case 'profile':
      return <Note title="Önce aracını ve yük tercihlerini kaydet" text="Sana uyan ilanları bulmak için aracını ve çalıştığın bölgeleri bilmemiz gerekiyor." action="Yük tercihlerim" onAction={onPreferences} />;
    case 'empty':
      return <Note title="Bu aralıkta yakınında uygun ilan yok" text="Tarih aralığını genişletebilir ya da aramada yarıçapı değiştirebilirsin." action="Tüm ilanlara bak" onAction={onAll} />;
    default:
      return <NearList items={near.results.data?.items ?? []} now={near.now} onOpen={onOpen} onAll={onAll} />;
  }
}

function errorText(error: Error | null): string {
  return error instanceof ApiError ? error.message : 'İlanlar yüklenemedi.';
}

function NearList({ items, now, onOpen, onAll }: { items: MarketListing[]; now: Date; onOpen: (listing: MarketListing) => void; onAll: () => void }) {
  return (
    <View style={styles.list}>
      {items.slice(0, NEAR_LIMIT).map((listing, i) => (
        <Appear key={listing.id} index={i}>
          <NearCard listing={listing} now={now} onPress={() => onOpen(listing)} />
        </Appear>
      ))}
      {items.length > NEAR_LIMIT ? (
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={`Tümünü gör, ${items.length} ilan`} onPress={onAll} style={styles.all}>
          <Text style={styles.allText}>Tümünü gör · {items.length}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

function RangeTabs({ range, onRange }: { range: DateRange; onRange: (range: DateRange) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.segment}>
      {RANGE_TABS.map((tab) => {
        const on = tab.value === range;
        return (
          <Tappable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: on }}
            onPress={() => onRange(tab.value)}
            style={[styles.segmentItem, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{tab.label}</Text>
          </Tappable>
        );
      })}
    </View>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <View style={styles.loading}>
      <Text style={styles.muted}>{text}</Text>
      <SkeletonList count={2} label={text} />
    </View>
  );
}

function Note({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <View style={styles.note}>
      <Text style={styles.noteTitle}>{title}</Text>
      <Text style={styles.muted}>{text}</Text>
      <Tappable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={styles.noteAction}>
        <Text style={styles.noteActionText}>{action}</Text>
      </Tappable>
    </View>
  );
}

/** Başlıktaki ince eş yükselti çizgileri (harita dokusu). */
function Waves() {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden>
      {[40, 95, 150, 205, 260].map((y, i) => (
        <Path
          key={y}
          d={`M-10 ${y} C 80 ${y - 30 + i * 4}, 160 ${y + 26}, 250 ${y - 6} S 360 ${y - 28}, 400 ${y - 8}`}
          stroke={colors.accentText}
          strokeOpacity={0.07}
          strokeWidth={1.5}
          fill="none"
        />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingBottom: TAB_BAR_SPACE },
  hero: { paddingHorizontal: 20, paddingBottom: 28, backgroundColor: colors.accent, overflow: 'hidden' },
  heroWithCard: { paddingBottom: 128 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  greeting: { flex: 1, fontSize: 17, color: colors.accentText },
  greetingName: { fontWeight: '800' },
  bell: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(36,39,44,0.08)', alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '800', color: colors.accent },
  title: { marginTop: 26, fontSize: 44, lineHeight: 50, fontWeight: '800', letterSpacing: -1.6, color: colors.accentText },
  /** Web'de adjustsFontSizeToFit çalışmadığı için uzun başlık baştan küçük yazılır, kesilmez. */
  titleLong: { fontSize: 36, lineHeight: 42 },
  lead: { marginTop: 8, marginBottom: 16, fontSize: 16, lineHeight: 22, color: colors.accentText },
  heroFoot: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  where: { flex: 1, fontSize: 16, color: colors.accentText },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillText: { fontSize: 16, fontWeight: '700', color: colors.inkText },
  jobWrap: { marginTop: -108, paddingHorizontal: 20 },
  body: { paddingHorizontal: 20, paddingTop: 24, gap: 20 },
  sectionRow: { marginBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  section: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.lg + 2, backgroundColor: '#E6E6E1' },
  segmentItem: { minWidth: 56, height: 44, paddingHorizontal: 12, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.ink },
  segmentText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  segmentTextOn: { color: colors.inkText },
  list: { gap: 12 },
  loading: { paddingVertical: 20, gap: 10 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  note: { padding: 18, gap: 8, borderRadius: radius.sheet - 4, backgroundColor: colors.surface, ...shadow },
  noteTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  noteAction: { marginTop: 6, alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.ink, justifyContent: 'center' },
  noteActionText: { fontSize: 15, fontWeight: '700', color: colors.inkText },
  all: { minHeight: 52, borderRadius: radius.xl, borderWidth: 1.5, borderColor: colors.inputBorder, alignItems: 'center', justifyContent: 'center' },
  allText: { fontSize: 16, fontWeight: '700', color: colors.text },
});
