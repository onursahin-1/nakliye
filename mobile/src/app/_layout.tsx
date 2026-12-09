import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { QueryClient } from '@tanstack/react-query';

import { createQueryClient } from '@/api/queryClient';
import { useOfflineSync } from '@/features/matching/useMatching';
import { TAB_ROUTES, TAB_SCREEN_OPTIONS } from '@/features/navigation/TabBar';
import { usePushNotifications } from '@/features/notifications/push';
import { useRealtime } from '@/features/realtime/useRealtime';
import { useAuthStore } from '@/stores/authStore';
import { FONT_FILES } from '@/ui/fontFiles';
import { LaunchScreen } from '@/ui/LaunchScreen';
import { colors } from '@/ui/theme';

// Sistemin sarı açılış ekranı, aynı görünen LaunchScreen çizilene kadar kalır.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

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
  // Yazı tipi yüklenemezse (ör. bozuk paket) uygulama sistem yazı tipiyle açılır, bekleyip kalmaz.
  // Ekranlar yazı tipi gelmeden çizilmez: Android, sonradan yüklenen yazı tipiyle yazıyı yeniden ölçmez.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      {/* FR-16: anlık bildirim yalnızca telefonda; web'de expo-notifications'ın bu API'leri yok (H18). */}
      {Platform.OS === 'web' ? null : <PushNotifications />}
      <OfflineSteps />
      <Realtime />
      {fontsReady ? <RootStack signedIn={signedIn} /> : null}
      <LaunchScreen ready={fontsReady && status !== 'loading'} fontsReady={fontsReady} />
    </QueryClientProvider>
  );
}

/** Ekranlar; oturuma göre açılabilecekler Stack.Protected ile ayrılır. */
function RootStack({ signedIn }: { signedIn: boolean }) {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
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
        <Stack.Screen name="pazar/[id]" />
        {/* Sekmeler: yerinde solarak değişir, yeni sayfa gibi kaymaz. */}
        {TAB_ROUTES.map((name) => (
          <Stack.Screen key={name} name={name} options={TAB_SCREEN_OPTIONS} />
        ))}
        <Stack.Screen name="is/[id]" />
        <Stack.Screen name="profil/[id]" />
        <Stack.Screen name="mesajlar/[id]" />
        <Stack.Screen name="donus/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="giris" />
        <Stack.Screen name="kod" />
        <Stack.Screen name="rol" />
      </Stack.Protected>
    </Stack>
  );
}

/** FR-16: anlık bildirim kaydı ve bildirime dokununca ekran açma (sorgu istemcisinin içinde çalışır). */
function PushNotifications() {
  usePushNotifications();
  return null;
}

/** Anlık olay kanalı (SignalR): sunucudaki değişiklikte ilgili listeler hemen yenilenir. */
function Realtime() {
  useRealtime();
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
