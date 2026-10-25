import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { CodeScreen } from '@/features/auth/CodeScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

function startOnCodeScreen(resendAvailableAt: string | null = null) {
  useAuthStore.setState({
    status: 'signedOut',
    signup: { phone: '+905321234567', resendAvailableAt, devCode: null, registrationToken: null },
  });
  return renderWithQuery(<CodeScreen />);
}

async function enterCodeAndVerify(code: string) {
  await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu'), code);
  await fireEvent.press(screen.getByRole('button', { name: 'Doğrula' }));
}

describe('CodeScreen (UC-07 adım 3)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('sends the user back to the phone screen without a number', async () => {
    useAuthStore.setState({ status: 'signedOut' });
    await renderWithQuery(<CodeScreen />);

    expect(screen.getByText('redirect:/giris')).toBeTruthy();
  });

  it('shows the number and enables verify only for 6 digits', async () => {
    await startOnCodeScreen();

    expect(screen.getByText('+90 532 123 45 67')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu'), '12a45');
    expect(screen.getByRole('button', { name: 'Doğrula' })).toBeDisabled();
  });

  it('closes the keyboard after the sixth digit', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await startOnCodeScreen();

    await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu'), '12345');
    expect(dismiss).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu'), '123456');
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('continues to role selection for a new number', async () => {
    mockApi({
      'POST /auth/otp/verify': { status: 200, body: { outcome: 'registrationRequired', session: null, registrationToken: 'reg-1' } },
    });
    await startOnCodeScreen();

    await enterCodeAndVerify('123456');

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/rol'));
    expect(useAuthStore.getState().signup.registrationToken).toBe('reg-1');
  });

  it('signs in an existing user', async () => {
    mockApi({
      'POST /auth/otp/verify': { status: 200, body: { outcome: 'authenticated', session: sampleSession(), registrationToken: null } },
    });
    await startOnCodeScreen();

    await enterCodeAndVerify('123456');

    await waitFor(() => expect(useAuthStore.getState().status).toBe('signedIn'));
  });

  it('shows remaining attempts for a wrong code', async () => {
    mockApi({ 'POST /auth/otp/verify': problem(400, 'validation', 'Kod yanlış. 1 deneme hakkın kaldı.') });
    await startOnCodeScreen();

    await enterCodeAndVerify('000000');

    expect(await screen.findByText('Kod yanlış. 1 deneme hakkın kaldı.')).toBeTruthy();
  });

  it('locks the form after the third wrong code (3a)', async () => {
    const until = new Date(2026, 10, 10, 9, 51);
    mockApi({ 'POST /auth/otp/verify': problem(423, 'locked', 'Numaran 10 dakika kilitlendi.', until.toISOString()) });
    await startOnCodeScreen();

    await enterCodeAndVerify('000000');

    expect(await screen.findByText(/09:51'den sonra yeni kod isteyebilirsin/)).toBeTruthy();
    expect(screen.getByLabelText('Doğrulama kodu').props.editable).toBe(false);
    expect(screen.getByRole('button', { name: 'Doğrula' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kodu tekrar gönder' })).toBeDisabled();
  });

  it('counts down before a new code can be requested', async () => {
    await startOnCodeScreen(new Date(Date.now() + 42_000).toISOString());

    expect(screen.getByRole('button', { name: /Kodu tekrar gönder · 0:4[12]/ })).toBeDisabled();
  });

  it('requests a new code when the wait is over', async () => {
    const fetchMock = mockApi({
      'POST /auth/otp': { status: 200, body: { expiresAt: 'x', resendAvailableAt: '2099-01-01T00:00:00Z', devCode: null } },
    });
    await startOnCodeScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Kodu tekrar gönder' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(useAuthStore.getState().signup.resendAvailableAt).toBe('2099-01-01T00:00:00Z'));
  });
});
