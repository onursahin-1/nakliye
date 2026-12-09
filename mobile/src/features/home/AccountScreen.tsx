import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import type { UserInfo } from '@/features/auth/api';
import { formatPhone } from '@/features/auth/phone';
import { TAB_BAR_SPACE, TabBar } from '@/features/navigation/TabBar';
import { StatusShade } from '@/ui/StatusShade';
import { useApiHealth } from '@/features/system/useApiHealth';
import { useAuthStore } from '@/stores/authStore';
import { ChevronRightIcon, FileIcon, TruckIcon, UserIcon } from '@/ui/icons';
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

/** "Hesabım" sekmesi: kim olduğu, hesap durumu, tercihler ve belgeler, herkese açık profil, sunucu durumu ve çıkış. */
export function AccountScreen() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const health = useApiHealth();

  if (!user) return null;
  const stage = stageOf(user);
  const ok = stage === 'active';

  return (
    <View style={styles.root}>
      <ScrollView testID="screen-scroll" contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16 }]} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.title}>
          Hesabım
        </Text>

        <View style={styles.card}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user.fullName, ROLE_LABELS[user.role])}</Text>
          </View>
          <View style={styles.flex}>
            {user.fullName ? <Text style={styles.name}>{user.fullName}</Text> : null}
            <Text style={styles.meta}>
              {ROLE_LABELS[user.role]} · {formatPhone(user.phone)}
            </Text>
            <View testID="account-state" style={styles.state}>
              <View style={[styles.dot, ok ? styles.dotOk : styles.dotWait]} />
              <Text style={[styles.stateText, ok ? styles.stateOk : styles.stateWait]}>{STAGE_TEXT[stage].title}</Text>
            </View>
          </View>
        </View>

        <View style={styles.links}>
          {accountLinks(user).map((link) => (
            <LinkRow
              key={link.href}
              label={link.label}
              hint={link.hint}
              icon={link.href === '/tercihler' ? <TruckIcon size={22} color={colors.text} /> : <FileIcon size={22} color={colors.text} />}
              onPress={() => router.push(link.href)}
            />
          ))}
          {user.role !== 'admin' && ok ? (
            <LinkRow
              label="Profilim"
              hint="Karşı tarafın gördüğü puanların ve yorumların"
              icon={<UserIcon size={22} color={colors.text} />}
              onPress={() => router.push({ pathname: '/profil/[id]', params: { id: user.id } })}
            />
          ) : null}
        </View>

        <View style={styles.spacer} />
        <Text testID="api-health" style={styles.health}>
          {healthText(health.status, health.data)}
        </Text>
        <Tappable accessibilityRole="button" onPress={() => void signOut()} style={styles.signOut}>
          <Text style={styles.signOutText}>Çıkış yap</Text>
        </Tappable>
      </ScrollView>
      <StatusShade />
      <TabBar active="/hesap" />
    </View>
  );
}

function LinkRow({ label, hint, icon, onPress }: { label: string; hint: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.linkRow}>
      <View style={styles.linkIcon}>{icon}</View>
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
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE },
  flex: { flex: 1, gap: 3 },
  title: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1.4, color: colors.text },
  card: { marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: radius.sheet - 4, backgroundColor: colors.surface, ...shadow },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 19, fontWeight: '800', color: colors.accent },
  name: { fontSize: 19, fontWeight: '800', color: colors.text },
  meta: { fontSize: 15, color: colors.textMuted },
  state: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: colors.success },
  dotWait: { backgroundColor: colors.accent },
  stateText: { fontSize: 14, fontWeight: '700' },
  stateOk: { color: colors.success },
  stateWait: { color: colors.link },
  links: { marginTop: 16, gap: 10 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.xl + 2,
    backgroundColor: colors.surface,
  },
  linkIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  linkHint: { fontSize: 13, color: colors.textMuted },
  spacer: { flex: 1, minHeight: 32 },
  health: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  signOut: {
    marginTop: 12,
    height: 54,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: { fontSize: 16, fontWeight: '700', color: colors.text },
});
