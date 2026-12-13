import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import type { UserInfo } from '@/features/auth/api';
import { formatPhone } from '@/features/auth/phone';
import { TAB_BAR_SPACE, TabBar } from '@/features/navigation/TabBar';
import { StatusShade } from '@/ui/StatusShade';
import { useApiHealth } from '@/features/system/useApiHealth';
import { useMyListings } from '@/features/listings/useListings';
import { useMyJobs } from '@/features/matching/useMatching';
import { trailerLabel } from '@/features/preferences/texts';
import { usePreferences } from '@/features/preferences/usePreferences';
import { useAuthStore } from '@/stores/authStore';
import { ArrowRightIcon, ChevronRightIcon, FileIcon, TruckIcon, UserIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import { initials } from './homeModel';
import { ROLE_LABELS, STAGE_TEXT, stageOf } from './HomeScreen';
import { Tappable } from '@/ui/Tappable';

type LinkHref = '/tercihler' | '/belgelerim' | '/basvuru' | '/belgeler';

/** Hesabın durumuna göre belgelerin görüldüğü ekran. Askıdaki hesapta belge ekranı yok. */
function documentsLink(user: UserInfo): { label: string; hint: string; href: LinkHref } | null {
  if (user.role === 'admin') return null;
  switch (stageOf(user)) {
    case 'active':
      // UC-01 4a: aktif hesap belgelerini görür; eksik, reddedilmiş ya da süresi dolanı yeniden yükler.
      return { label: 'Belgelerim', hint: 'Onay durumlarını gör, süresi dolanı yenile', href: '/belgelerim' };
    case 'review':
    case 'rejected':
      return { label: 'Belgelerim', hint: 'Başvurundaki belgeler ve onay durumları', href: '/basvuru' };
    case 'notSubmitted':
      return { label: 'Belgelerim', hint: 'Belgelerini tamamla ve onaya gönder', href: '/belgeler' };
    default:
      return null;
  }
}

/** Şoför onay beklerken de tercihlerini kaydedebilir (UC-01); belgeler hesabın her aşamasında görülebilir. */
export function accountLinks(user: UserInfo): { label: string; hint: string; href: LinkHref }[] {
  const links: { label: string; hint: string; href: LinkHref }[] = [];
  if (user.role === 'driver' && user.status !== 'suspended') {
    links.push({ label: 'Yük tercihlerim', hint: 'Aracın, yük türleri, mesafe ve bölgeler', href: '/tercihler' });
  }
  const documents = documentsLink(user);
  if (documents) links.push(documents);
  return links;
}

export function healthText(status: 'pending' | 'error' | 'success', data: string | undefined): string {
  if (status === 'pending') return 'Sunucu kontrol ediliyor…';
  if (status === 'error') return 'Sunucuya ulaşılamıyor';
  return data === 'healthy' ? 'Sunucu ve veritabanı hazır' : 'Sunucu açık, veritabanı veya dosya deposu hazır değil';
}

/** Hesap durumunun yanındaki koçan: işverende yayındaki ilan sayısı, şoförde süren işler. */
function useStubCount(user: UserInfo): { value: number; label: string } | null {
  const active = user.status === 'active';
  const listings = useMyListings(active && user.role === 'shipper');
  const jobs = useMyJobs(active && user.role === 'driver');
  if (!active) return null;
  if (user.role === 'shipper' && listings.data) return { value: listings.data.filter((l) => l.status === 'published').length, label: 'ilan yayında' };
  if (user.role === 'driver' && jobs.data) return { value: jobs.data.filter((j) => ['matched', 'loaded', 'inTransit'].includes(j.status)).length, label: 'süren iş' };
  return null;
}

/** "Hesabım" sekmesi (tasarım: B3): koyu başlıkta kim olduğu ve hesap durumu, altta bağlantılar, sunucu durumu ve çıkış. */
export function AccountScreen() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const router = useRouter();
  const health = useApiHealth();

  if (!user) return null;
  const links = accountLinks(user);
  const profile = user.role !== 'admin' && stageOf(user) === 'active';

  return (
    <View style={styles.root}>
      <ScrollView testID="screen-scroll" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <AccountHero user={user} />

        <View style={styles.body}>
          {user.role === 'driver' && user.status !== 'suspended' ? <VehicleCard onEdit={() => router.push('/tercihler')} /> : null}
          {links.length > 0 || profile ? (
            <View style={styles.group}>
              {links.map((link, i) => (
                <LinkRow
                  key={link.href}
                  first={i === 0}
                  label={link.label}
                  hint={link.hint}
                  icon={link.href === '/tercihler' ? <TruckIcon size={22} color={colors.accentText} /> : <FileIcon size={22} color={colors.accent} />}
                  tone={link.href === '/tercihler' ? 'yellow' : 'dark'}
                  onPress={() => router.push(link.href)}
                />
              ))}
              {profile ? (
                <LinkRow
                  first={links.length === 0}
                  label="Profilim"
                  hint="Karşı tarafın gördüğü puanların ve yorumların"
                  icon={<UserIcon size={22} color={colors.text} />}
                  tone="light"
                  onPress={() => router.push({ pathname: '/profil/[id]', params: { id: user.id } })}
                />
              ) : null}
            </View>
          ) : null}

          <Tappable accessibilityRole="button" accessibilityLabel="Çıkış yap" onPress={() => void signOut()} style={[styles.group, styles.signOut]}>
            <View style={[styles.linkIcon, styles.signOutIcon]}>
              <ArrowRightIcon size={20} color={colors.dangerText} />
            </View>
            <Text style={styles.signOutText}>Çıkış yap</Text>
          </Tappable>

          <View style={styles.healthRow}>
            <View style={[styles.healthDot, health.data === 'healthy' ? styles.dotOk : styles.dotWait]} />
            <Text testID="api-health" style={styles.health}>
              {healthText(health.status, health.data)}
            </Text>
          </View>
        </View>
      </ScrollView>
      <StatusShade color={colors.ink} />
      <TabBar active="/hesap" />
    </View>
  );
}

/** Şoförün kayıtlı aracı: plaka levhası, dorse ve kapasite (UC-01; düzenleme "Yük tercihlerim"de). */
function VehicleCard({ onEdit }: { onEdit: () => void }) {
  const preferences = usePreferences();
  const vehicle = preferences.data?.vehicle;
  if (!vehicle) return null;
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`Aracım: ${vehicle.plate}, düzenle`} onPress={onEdit} style={[styles.group, styles.vehicle]}>
      <View style={styles.plate}>
        <View style={styles.plateBand}>
          <Text style={styles.plateTr}>TR</Text>
        </View>
        <Text style={styles.plateText} numberOfLines={1}>
          {plateText(vehicle.plate)}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.vehicleKicker}>ARACIM</Text>
        <Text style={styles.vehicleLine}>{trailerLabel(vehicle.trailerType)}</Text>
        <Text style={styles.vehicleSub}>{String(vehicle.capacityTons).replace('.', ',')} ton kapasite</Text>
      </View>
      <ChevronRightIcon size={20} color={colors.textMuted} />
    </Tappable>
  );
}

/** "34TST102" → "34 TST 102": il kodu, harfler ve sayılar arasına boşluk. */
export function plateText(plate: string): string {
  const compact = plate.replace(/\s+/g, '').toLocaleUpperCase('tr');
  const match = /^(\d{2})([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/.exec(compact);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : plate;
}

function AccountHero({ user }: { user: UserInfo }) {
  const insets = useSafeAreaInsets();
  const stage = stageOf(user);
  const ok = stage === 'active';
  const stub = useStubCount(user);
  return (
    <View style={[styles.hero, { paddingTop: insets.top + 20 }]}>
      <View style={styles.heroTop}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(user.fullName, ROLE_LABELS[user.role])}</Text>
        </View>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={styles.name} numberOfLines={1}>
            {user.fullName ?? 'Hesabım'}
          </Text>
          <Text style={styles.meta}>
            {ROLE_LABELS[user.role]} · {formatPhone(user.phone)}
          </Text>
        </View>
      </View>
      <View style={styles.stateTicket}>
        <View testID="account-state" style={styles.state}>
          <View style={[styles.dot, ok ? styles.dotOk : styles.dotWait]} />
          <View style={styles.flex}>
            <Text style={styles.stateTitle}>{STAGE_TEXT[stage].title}</Text>
            <Text style={styles.stateBody}>{ok && user.role === 'shipper' ? 'Belgelerin onaylı, ilan verebilirsin.' : STAGE_TEXT[stage].body}</Text>
          </View>
        </View>
        {stub ? (
          <View style={styles.stub}>
            <Text style={styles.stubValue}>{stub.value}</Text>
            <Text style={styles.stubLabel}>{stub.label}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

type Tone = 'yellow' | 'dark' | 'light';
const ICON_BG: Record<Tone, string> = { yellow: colors.accentSoft, dark: colors.ink, light: colors.background };

function LinkRow({ label, hint, icon, tone, first, onPress }: { label: string; hint: string; icon: React.ReactNode; tone: Tone; first: boolean; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.linkRow, !first && styles.linkDivider]}>
      <View style={[styles.linkIcon, { backgroundColor: ICON_BG[tone] }]}>{icon}</View>
      <View style={styles.flex}>
        <Text style={styles.linkTitle}>{label}</Text>
        <Text style={styles.linkHint}>{hint}</Text>
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingBottom: TAB_BAR_SPACE },
  flex: { flex: 1, gap: 2 },
  hero: { paddingHorizontal: 20, paddingBottom: 24, gap: 18, backgroundColor: colors.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800', color: colors.accentText },
  name: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, color: colors.inkText },
  meta: { fontSize: 14, color: colors.inkMuted },
  stateTicket: { flexDirection: 'row', borderRadius: radius.xl, overflow: 'hidden' },
  state: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.inkRaised },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOk: { backgroundColor: '#5BD08A' },
  dotWait: { backgroundColor: colors.accent },
  stateTitle: { fontSize: 15, fontWeight: '700', color: colors.inkText },
  stateBody: { fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  stub: { width: 88, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: colors.ink },
  stubValue: { fontSize: 22, fontWeight: '800', color: colors.accentText },
  stubLabel: { fontSize: 12, fontWeight: '700', color: colors.accentText, textAlign: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 20, gap: 12 },
  group: { borderRadius: 24, backgroundColor: colors.surface, overflow: 'hidden', ...shadow },
  vehicle: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  plate: { flexDirection: 'row', alignItems: 'stretch', height: 40, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, overflow: 'hidden', backgroundColor: colors.surface },
  plateBand: { width: 18, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 3, backgroundColor: colors.info },
  plateTr: { fontSize: 8, fontWeight: '700', color: colors.surface },
  plateText: { paddingHorizontal: 10, alignSelf: 'center', fontSize: 17, fontWeight: '800', letterSpacing: 0.6, color: colors.text },
  vehicleKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  vehicleLine: { fontSize: 15, fontWeight: '600', color: colors.text },
  vehicleSub: { fontSize: 13, color: colors.textMuted },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 16, paddingVertical: 12 },
  linkDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  linkIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  linkHint: { fontSize: 13, color: colors.textMuted },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16 },
  signOutIcon: { backgroundColor: colors.dangerSoft },
  signOutText: { fontSize: 17, fontWeight: '700', color: colors.dangerText },
  healthRow: { marginTop: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  healthDot: { width: 7, height: 7, borderRadius: 4 },
  health: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
