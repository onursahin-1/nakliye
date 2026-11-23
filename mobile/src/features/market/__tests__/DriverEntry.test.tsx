import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { HomeScreen } from '@/features/home/HomeScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession, sampleUser } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

async function open(user: object) {
  await useAuthStore.getState().setSession(sampleSession());
  mockApi({ 'GET /me': { status: 200, body: user }, 'GET /health/ready': { status: 200, body: 'Healthy' } });
  await renderWithQuery(<HomeScreen />);
}

describe('Şoför ana ekranından yük pazarı (UC-03)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('opens the market for an active driver', async () => {
    await open({ ...sampleUser, status: 'active' });

    await fireEvent.press(await screen.findByRole('button', { name: 'Yük ara' }));

    expect(router.push).toHaveBeenCalledWith('/pazar');
  });

  it('does not offer it before approval', async () => {
    await open(sampleUser);

    expect(await screen.findByText('Belgelerini tamamla')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yük ara' })).toBeNull();
  });
});
