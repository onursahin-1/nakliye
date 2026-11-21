import { cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import type { ReactNode } from 'react';

import { registerForPush, usePushNotifications } from '@/features/notifications/push';
import { pushTokenMemory } from '@/features/notifications/pushToken';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();
const TOKEN = 'ExponentPushToken[test0123456789]';
const mocked = jest.mocked(Notifications);

function sentTo(fetchMock: jest.Mock, method: string, path: string) {
  return fetchMock.mock.calls.find(([url, init]) => String(url).endsWith(path) && (init as RequestInit | undefined)?.method === method);
}

function allow() {
  mocked.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true } as Notifications.NotificationPermissionsStatus);
  mocked.requestPermissionsAsync.mockResolvedValueOnce({ granted: true, canAskAgain: true } as Notifications.NotificationPermissionsStatus);
}

describe('FR-16 anlık bildirim kaydı', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    pushTokenMemory.set(null);
    jest.clearAllMocks();
  });

  it('asks for permission and registers the phone with the server', async () => {
    const fetchMock = mockApi({ 'PUT /notifications/push-token': { status: 204 } });
    allow();

    const token = await registerForPush('eas-project-1');

    expect(token).toBe(TOKEN);
    expect(mocked.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'eas-project-1' });
    const call = sentTo(fetchMock, 'PUT', '/notifications/push-token');
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ token: TOKEN });
    expect(pushTokenMemory.get()).toBe(TOKEN);
  });

  it('does nothing when permission is refused', async () => {
    const fetchMock = mockApi({});

    expect(await registerForPush('eas-project-1')).toBeNull();
    expect(mocked.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips push without an EAS project (Expo Go); the in-app inbox still works', async () => {
    expect(await registerForPush(null)).toBeNull();
    expect(mocked.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('removes the phone from the server on sign-out', async () => {
    const fetchMock = mockApi({ 'POST /notifications/push-token/remove': { status: 204 }, 'POST /auth/logout': { status: 204 } });
    pushTokenMemory.set(TOKEN);

    await useAuthStore.getState().signOut();

    const call = sentTo(fetchMock, 'POST', '/notifications/push-token/remove');
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ token: TOKEN });
    expect((call?.[1] as RequestInit & { headers: Record<string, string> }).headers.Authorization).toBe('Bearer access-1');
    expect(pushTokenMemory.get()).toBeNull();
  });

  it('opens the right screen when a notification is tapped, once', async () => {
    mockApi({});
    const response = {
      actionIdentifier: 'default',
      notification: { request: { identifier: 'push-1', content: { data: { kind: 'messageReceived', jobId: 'job-7' } } } },
    };
    mocked.useLastNotificationResponse.mockReturnValue(response as unknown as Notifications.NotificationResponse);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

    const { rerender } = await renderHook(() => usePushNotifications(), { wrapper });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/mesajlar/[id]', params: { id: 'job-7' } }));
    await rerender({});

    expect(router.push).toHaveBeenCalledTimes(1);
    mocked.useLastNotificationResponse.mockReturnValue(undefined);
  });
});
