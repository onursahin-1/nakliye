import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { UserInfo } from '@/features/auth/api';
import { authApi } from '@/features/auth/api';
import { formatPhone } from '@/features/auth/phone';
import { ShipperListings } from '@/features/listings/ShipperListings';
import { MyRequestsEntry } from '@/features/matching/MyRequestsScreen';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { useApiHealth } from '@/features/system/useApiHealth';
import { useAuthStore, withAccessToken } from '@/stores/authStore';
import { PrimaryButton, Screen } from '@/ui/components';
import { ChevronRightIcon, ClockIcon, FileIcon, SearchIcon, TruckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

const ROLE_LABELS: Record<UserInfo['role'], string> = {
  driver: 'Şoför',
  shipper: 'İşveren',
  admin: 'Yönetici',
};

type AccountStage = 'notSubmitted' | 'review' | 'rejected' | 'active' | 'suspended';

type StageText = { title: string; body: string; action?: { label: string; href: '/belgeler' | '/basvuru' } };

const STAGE_TEXT: Record<AccountStage, StageText> = {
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

function healthText(status: 'pending' | 'error' | 'success', data: string | undefined): string {
  if (status === 'pending') return 'Sunucu kontrol ediliyor…';
  if (status === 'error') return 'Sunucuya ulaşılamıyor';
  return data === 'healthy' ? 'Sunucu ve veritabanı hazır' : 'Sunucu açık, veritabanı veya dosya deposu hazır değil';
}

type LinkHref = '/tercihler' | '/belgelerim';

/** Şoför onay beklerken de tercihlerini kaydedebilir (UC-01); belge yenileme yalnızca aktif hesapta (UC-01 4a). */
export function accountLinks(user: UserInfo): { label: string; hint: string; href: LinkHref }[] {
  const links: { label: string; hint: string; href: LinkHref }[] = [];
  if (user.role === 'driver' && user.status !== 'suspended') {
    links.push({ label: 'Yük tercihlerim', hint: 'Aracın, yük türleri, mesafe ve bölgeler', href: '/tercihler' });
  }
  if (user.status === 'active') {
    links.push({ label: 'Belgelerim', hint: 'Eksik ya da süresi dolan belgeni yükle', href: '/belgelerim' });
  }
  return links;
}

function AccountLinks({ user, onOpen }: { user: UserInfo; onOpen: (href: LinkHref) => void }) {
  const links = accountLinks(user);
  if (links.length === 0) return null;
  return (
    <View style={styles.links}>
      {links.map((link) => (
        <Pressable key={link.href} accessibilityRole="button" accessibilityLabel={link.label} onPress={() => onOpen(link.href)} style={styles.linkRow}>
          {link.href === '/tercihler' ? <TruckIcon size={20} color={colors.accent} /> : <FileIcon size={20} color={colors.accent} />}
          <View style={styles.statusBody}>
            <Text style={styles.linkTitle}>{link.label}</Text>
            <Text style={styles.linkHint}>{link.hint}</Text>
          </View>
          <ChevronRightIcon size={18} color={colors.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** UC-03: onaylı şoförün yük pazarına girişi (tasarım: pano 30). */
function MarketEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Yük ara" onPress={onOpen} style={styles.market}>
      <View style={styles.marketIcon}>
        <SearchIcon size={24} strokeWidth={2.2} color={colors.accentText} />
      </View>
      <View style={styles.statusBody}>
        <Text style={styles.marketTitle}>Yük ara</Text>
        <Text style={styles.marketText}>Güzergahına ve aracına uygun ilanlar</Text>
      </View>
      <ChevronRightIcon size={20} color={colors.accentText} />
    </Pressable>
  );
}

/**
 * Hesap durumu. Aktif hesapta yapılacak bir şey olmadığı için yalnızca küçük bir etiket gösterilir;
 * diğer durumlarda açıklama ve ilgili düğme kartta kalır.
 */
function AccountStatus({ stage, onAction }: { stage: AccountStage; onAction: (href: '/belgeler' | '/basvuru') => void }) {
  const status = STAGE_TEXT[stage];
  if (stage === 'active') {
    return (
      <View testID="account-status" style={styles.activeRow}>
        <View style={styles.activeDot} />
        <Text style={styles.activeText}>{status.title}</Text>
      </View>
    );
  }
  return (
    <View>
      <View testID="account-status" style={styles.statusCard}>
        <ClockIcon size={22} color={colors.accent} />
        <View style={styles.statusBody}>
          <Text style={styles.statusTitle}>{status.title}</Text>
          <Text style={styles.statusText}>{status.body}</Text>
        </View>
      </View>
      {status.action ? (
        <View style={styles.action}>
          <PrimaryButton label={status.action.label} onPress={() => onAction(status.action!.href)} />
        </View>
      ) : null}
    </View>
  );
}

/** Giriş sonrası ana ekran: hesap durumu, işverende ilanlar (UC-02), şoförde tercihler ve belgeler. */
export function HomeScreen() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const signOut = useAuthStore((state) => state.signOut);
  const justRegistered = useAuthStore((state) => state.justRegistered);
  const setJustRegistered = useAuthStore((state) => state.setJustRegistered);
  const router = useRouter();
  const health = useApiHealth();

  // Kayıt yeni bittiyse akış belge ekranıyla (Kayıt 4/4) devam eder.
  useEffect(() => {
    if (!justRegistered) return;
    setJustRegistered(false);
    router.push('/belgeler');
  }, [justRegistered, setJustRegistered, router]);

  // Onay durumu yönetici panelinden değişebilir; ekran her açıldığında güncel hâli sorulur.
  const me = useQuery({ queryKey: ['me'], queryFn: () => withAccessToken(authApi.me) });
  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  if (!user) return null;

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <TruckIcon size={22} strokeWidth={2.2} color={colors.accentText} />
        </View>
        <Text style={styles.brandName}>Nakliye</Text>
        <View style={styles.spacer} />
        <NotificationBell onOpen={() => router.push('/bildirimler')} />
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        Hoş geldin
      </Text>
      <Text style={styles.meta}>
        {ROLE_LABELS[user.role]} · {formatPhone(user.phone)}
      </Text>

      <AccountStatus stage={stageOf(user)} onAction={(href) => router.push(href)} />

      {user.role === 'driver' && user.status === 'active' ? <MarketEntry onOpen={() => router.push('/pazar')} /> : null}

      {user.role === 'driver' && user.status === 'active' ? <MyRequestsEntry onOpen={() => router.push('/taleplerim')} /> : null}

      {user.role === 'shipper' ? <ShipperListings user={user} onNew={() => router.push('/yeni-ilan')} onOpen={(id) => router.push({ pathname: '/ilan/[id]', params: { id } })} /> : null}

      <AccountLinks user={user} onOpen={(href) => router.push(href)} />

      <View style={styles.spacer} />
      <Text testID="api-health" style={styles.health}>
        {healthText(health.status, health.data)}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => void signOut()} style={styles.signOut}>
        <Text style={styles.signOutText}>Çıkış yap</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  market: { marginTop: 22, padding: 16, borderRadius: radius.xl, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', gap: 14 },
  marketIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(26,19,0,0.12)', alignItems: 'center', justifyContent: 'center' },
  marketTitle: { fontSize: 19, fontWeight: '700', color: colors.accentText },
  marketText: { fontSize: 14, color: colors.accentText },
  brandName: { fontSize: 26, fontWeight: '700', color: colors.text },
  title: { marginTop: 36, fontSize: 34, fontWeight: '700', color: colors.text },
  meta: { marginTop: 6, fontSize: 16, color: colors.textMuted },
  statusCard: {
    marginTop: 24,
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  action: { marginTop: 16 },
  activeRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  activeText: { fontSize: 14, fontWeight: '600', color: colors.success },
  links: { marginTop: 24, gap: 10 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  linkTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  linkHint: { fontSize: 13, color: colors.textMuted },
  statusBody: { flex: 1, gap: 4 },
  statusTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  statusText: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  spacer: { flex: 1 },
  health: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  signOut: {
    marginTop: 12,
    height: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: { fontSize: 16, fontWeight: '600', color: colors.text },
});
