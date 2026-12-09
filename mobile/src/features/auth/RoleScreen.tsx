import { useMutation } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { authApi } from '@/features/auth/api';
import { useAuthStore } from '@/stores/authStore';
import { BackButton, ErrorNote, ProgressSteps, Screen, textStyles } from '@/ui/components';
import { BuildingIcon, ChevronRightIcon, TruckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

type SelectableRole = 'driver' | 'shipper';

type RoleOption = {
  role: SelectableRole;
  title: string;
  description: string;
  requirements: string;
  icon: ReactNode;
  iconBackground: string;
};

const OPTIONS: RoleOption[] = [
  {
    role: 'driver',
    title: 'Şoförüm',
    description: 'Güzergahıma uygun yük bul, işi al, kazancını komisyoncuya bölüşmeden al.',
    requirements: 'Gerekenler: ehliyet, SRC belgesi, varsa ADR belgesi',
    icon: <TruckIcon size={28} color={colors.link} />,
    iconBackground: colors.accentSoft,
  },
  {
    role: 'shipper',
    title: 'İşverenim',
    description: 'Yük ilanı ver, puanları görünen uygun şoförü seç, ödemeyi teslimde onayla.',
    requirements: 'Gerekenler: firma unvanı, vergi numarası, vergi levhası',
    icon: <BuildingIcon size={28} color={colors.shipper} />,
    iconBackground: colors.shipperSoft,
  },
];

/** UC-07 adım 4: rol seçimi. Seçimle hesap "onay bekliyor" durumunda açılır. */
export function RoleScreen() {
  const router = useRouter();
  const registrationToken = useAuthStore((state) => state.signup.registrationToken);
  const setSession = useAuthStore((state) => state.setSession);
  const setJustRegistered = useAuthStore((state) => state.setJustRegistered);

  const register = useMutation({
    mutationFn: (role: SelectableRole) => authApi.register(registrationToken ?? '', role),
    // Oturum açılınca _layout.tsx giriş ekranlarını kapatıp ana ekrana geçer; ana ekran da belge ekranını açar.
    onSuccess: (session) => {
      setJustRegistered(true);
      return setSession(session);
    },
  });

  if (!registrationToken) return <Redirect href="/giris" />;

  const error = register.error instanceof ApiError ? register.error : null;

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton label="Kod ekranına dön" onPress={() => router.back()} />
        <ProgressSteps current={3} />
      </View>

      <Text accessibilityRole="header" style={textStyles.title}>
        Uygulamayı nasıl kullanacaksın?
      </Text>
      <Text style={textStyles.lead}>
        Bir hesap tek rolle çalışır. Hem yük taşıyıp hem yük veriyorsan iki ayrı numarayla iki hesap açabilirsin.
      </Text>

      <View style={styles.options}>
        {OPTIONS.map((option) => (
          <Tappable
            key={option.role}
            accessibilityRole="button"
            accessibilityState={{ disabled: register.isPending }}
            disabled={register.isPending}
            onPress={() => register.mutate(option.role)}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
            <View style={[styles.iconBox, { backgroundColor: option.iconBackground }]}>{option.icon}</View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{option.title}</Text>
              <Text style={styles.cardDescription}>{option.description}</Text>
              <Text style={styles.cardRequirements}>{option.requirements}</Text>
            </View>
            <View style={styles.chevron}>
              <ChevronRightIcon size={20} color={colors.textMuted} />
            </View>
          </Tappable>
        ))}
      </View>

      {error ? (
        <View style={styles.error}>
          <ErrorNote>{error.message}</ErrorNote>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <Text style={textStyles.footnote}>Belgelerin yönetici tarafından onaylanınca hesabın aktif olur.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  options: { marginTop: 28, gap: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardPressed: { borderColor: colors.accent },
  iconBox: { width: 52, height: 52, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  cardDescription: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  cardRequirements: { marginTop: 6, fontSize: 13, color: colors.textSecondary },
  chevron: { marginTop: 16 },
  error: { marginTop: 16 },
  spacer: { flex: 1 },
});
