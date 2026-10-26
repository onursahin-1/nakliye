import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { UserInfo } from '@/features/auth/api';
import { authApi } from '@/features/auth/api';
import { formatPhone } from '@/features/auth/phone';
import { useApiHealth } from '@/features/system/useApiHealth';
import { useAuthStore, withAccessToken } from '@/stores/authStore';
import { PrimaryButton, Screen } from '@/ui/components';
import { ClockIcon, TruckIcon } from '@/ui/icons';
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
  return data === 'healthy' ? 'Sunucu ve veritabanı hazır' : 'Sunucu hazır değil';
}

/** Giriş sonrası geçici ana ekran: hesap durumu ve çıkış. İlan ekranları Sprint 2'nin sonraki işleri. */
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
  const status = STAGE_TEXT[stageOf(user)];

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <TruckIcon size={22} strokeWidth={2.2} color={colors.accentText} />
        </View>
        <Text style={styles.brandName}>Nakliye</Text>
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        Hoş geldin
      </Text>
      <Text style={styles.meta}>
        {ROLE_LABELS[user.role]} · {formatPhone(user.phone)}
      </Text>

      <View testID="account-status" style={styles.statusCard}>
        <ClockIcon size={22} color={colors.accent} />
        <View style={styles.statusBody}>
          <Text style={styles.statusTitle}>{status.title}</Text>
          <Text style={styles.statusText}>{status.body}</Text>
        </View>
      </View>
      {status.action ? (
        <View style={styles.action}>
          <PrimaryButton label={status.action.label} onPress={() => router.push(status.action!.href)} />
        </View>
      ) : null}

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
