import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import type { QueryClient } from '@tanstack/react-query';

import { createQueryClient } from '@/api/queryClient';
import { useOfflineSync } from '@/features/matching/useMatching';
import { usePushNotifications } from '@/features/notifications/push';
import { useAuthStore } from '@/stores/authStore';
import { colors } from '@/ui/theme';

/**
 * Oturuma göre hangi ekranların açılabileceği burada belirlenir (Stack.Protected).
 * Giriş yapılınca giriş ekranları geçmişten silinir ve ana ekrana geçilir; çıkışta tersi olur.
 */
export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const status = useAuthStore((state) => state.status);
  const restore = useAuthStore((state) => state.restore);
  useClearCacheOnUserChange(queryClient);

  // Uygulama açılırken kayıtlı oturum varsa sessizce yenilenir.
  useEffect(() => {
    void restore();
  }, [restore]);

  const signedIn = status === 'signedIn';

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      {/* FR-16: anlık bildirim yalnızca telefonda; web'de expo-notifications'ın bu API'leri yok (H18). */}
      {Platform.OS === 'web' ? null : <PushNotifications />}
      <OfflineSteps />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="belgeler" />
          <Stack.Screen name="basvuru" />
          <Stack.Screen name="tercihler" />
          <Stack.Screen name="belgelerim" />
          <Stack.Screen name="yeni-ilan" />
          <Stack.Screen name="ilan/[id]" />
          <Stack.Screen name="ilan/duzenle/[id]" />
          <Stack.Screen name="ilan/soforler/[id]" />
          <Stack.Screen name="pazar/index" />
          <Stack.Screen name="pazar/[id]" />
          <Stack.Screen name="taleplerim" />
          <Stack.Screen name="is/[id]" />
          <Stack.Screen name="profil/[id]" />
          <Stack.Screen name="mesajlar/[id]" />
          <Stack.Screen name="donus/[id]" />
          <Stack.Screen name="bildirimler" />
          <Stack.Screen name="hesap" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="giris" />
          <Stack.Screen name="kod" />
          <Stack.Screen name="rol" />
        </Stack.Protected>
      </Stack>
      {status === 'loading' ? (
        <View style={styles.splash}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
    </QueryClientProvider>
  );
}

/** FR-16: anlık bildirim kaydı ve bildirime dokununca ekran açma (sorgu istemcisinin içinde çalışır). */
function PushNotifications() {
  usePushNotifications();
  return null;
}

/** UC-12 4a: bağlantısızken kaydedilen şoför adımlarını bağlantı gelince gönderir. */
function OfflineSteps() {
  useOfflineSync();
  return null;
}

/**
 * Önbellekteki veriler (kullanıcı, belgeler, ilanlar) önceki hesaba aittir: çıkışta ya da başka hesaba geçişte silinir.
 * Yoksa şoför hesabından çıkıp işveren hesabına girince bir an şoför ekranı görünür.
 */
function useClearCacheOnUserChange(queryClient: QueryClient) {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const previous = useRef(userId);
  useEffect(() => {
    if (previous.current !== null && previous.current !== userId) queryClient.clear();
    previous.current = userId;
  }, [userId, queryClient]);
}

const styles = StyleSheet.create({
  splash: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
