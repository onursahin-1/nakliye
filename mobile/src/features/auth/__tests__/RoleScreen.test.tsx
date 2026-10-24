import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { RoleScreen } from '@/features/auth/RoleScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

function startWithTicket() {
  useAuthStore.setState({
    status: 'signedOut',
    signup: { phone: '+905321234567', resendAvailableAt: null, devCode: null, registrationToken: 'reg-1' },
  });
  return renderWithQuery(<RoleScreen />);
}

describe('RoleScreen (UC-07 adım 4)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('requires a verified number', async () => {
    useAuthStore.setState({ status: 'signedOut' });
    await renderWithQuery(<RoleScreen />);

    expect(screen.getByText('redirect:/giris')).toBeTruthy();
  });

  it('registers as a driver and signs in', async () => {
    const fetchMock = mockApi({ 'POST /auth/register': { status: 200, body: sampleSession() } });
    await startWithTicket();

    await fireEvent.press(screen.getByText('Şoförüm'));

    await waitFor(() => expect(useAuthStore.getState().status).toBe('signedIn'));
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body)).toEqual({
      registrationToken: 'reg-1',
      role: 'driver',
    });
  });

  it('shows why registration failed', async () => {
    mockApi({ 'POST /auth/register': problem(401, 'unauthorized', 'Kayıt biletinin süresi dolmuş.') });
    await startWithTicket();

    await fireEvent.press(screen.getByText('İşverenim'));

    expect(await screen.findByText('Kayıt biletinin süresi dolmuş.')).toBeTruthy();
  });
});
