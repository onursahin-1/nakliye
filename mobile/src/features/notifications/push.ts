import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuthStore } from '@/stores/authStore';

import { INBOX_KEY, notificationsApi } from './api';
import { pushTokenMemory } from './pushToken';
import { targetOfPushData } from './targets';

// Uygulama açıkken gelen bildirim de üstte görünür.
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** EAS proje kimliği: Expo push token'ı almak için gerekir (app.json → extra.eas.projectId). */
export function easProjectId(): string | null {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return fromConfig ?? Constants.easConfig?.projectId ?? null;
}

async function askPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * İzin istenir, Expo push token'ı alınır ve sunucuya kaydedilir. İzin yoksa, web'de ya da EAS proje kimliği
 * tanımlı değilse (Expo Go ile geliştirme) sessizce vazgeçilir: bildirimler yine uygulama içindeki kutuda görünür.
 */
export async function registerForPush(projectId = easProjectId()): Promise<string | null> {
  if (Platform.OS === 'web' || !projectId) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Bildirimler', importance: AndroidImportance.HIGH });
  }
  if (!(await askPermission())) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await notificationsApi.registerToken(data);
    pushTokenMemory.set(data);
    return data;
  } catch {
    return null;
  }
}

/**
 * Giriş yapılınca telefon anlık bildirim için kaydedilir; bildirim gelince kutu yenilenir; bildirime dokununca ilgili
 * ekran açılır (uygulama kapalıyken dokunulduysa da).
 */
export function usePushNotifications() {
  const signedIn = useAuthStore((state) => state.status === 'signedIn');
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const client = useQueryClient();
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (signedIn && userId) void registerForPush();
  }, [signedIn, userId]);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => void client.invalidateQueries({ queryKey: INBOX_KEY }));
    return () => subscription.remove();
  }, [client]);

  useEffect(() => {
    const identifier = response?.notification.request.identifier ?? null;
    if (!signedIn || !response || handled.current === identifier) return;
    handled.current = identifier;
    const target = targetOfPushData(response.notification.request.content.data);
    router.push(target ?? '/bildirimler');
    void client.invalidateQueries({ queryKey: INBOX_KEY });
  }, [response, signedIn, router, client]);
}
