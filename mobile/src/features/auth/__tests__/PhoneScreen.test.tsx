import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { PhoneScreen } from '@/features/auth/PhoneScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';
import { router } from '@/test/routerMock';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

describe('PhoneScreen (UC-07 adım 1)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('keeps the button disabled until the number is valid', async () => {
    await renderWithQuery(<PhoneScreen />);
    const button = screen.getByRole('button', { name: 'Kodu gönder' });
    expect(button).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '0532 123 45 67');

    expect(button).toBeEnabled();
  });

  it('closes the keyboard once the number is complete (iOS number pad has no return key)', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await renderWithQuery(<PhoneScreen />);

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '532123456');
    expect(dismiss).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '5321234567');
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('closes the keyboard when tapping outside the input', async () => {
    await renderWithQuery(<PhoneScreen />);

    expect(screen.getByTestId('screen-scroll').props.keyboardShouldPersistTaps).toBe('handled');
    expect(screen.getByTestId('screen-scroll').props.keyboardDismissMode).toBe('on-drag');
  });

  it('explains the expected format for a wrong number', async () => {
    await renderWithQuery(<PhoneScreen />);

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '2121234567');

    expect(screen.getByText('Numara 5 ile başlayan 10 haneden oluşmalı.')).toBeTruthy();
  });

  it('requests a code and moves to the code screen', async () => {
    const fetchMock = mockApi({
      'POST /auth/otp': { status: 200, body: { expiresAt: 'x', resendAvailableAt: '2026-11-10T09:01:00Z', devCode: null } },
    });
    await renderWithQuery(<PhoneScreen />);

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '5321234567');
    await fireEvent.press(screen.getByRole('button', { name: 'Kodu gönder' }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/kod'));
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body)).toEqual({ phone: '+905321234567' });
    expect(useAuthStore.getState().signup).toMatchObject({ phone: '+905321234567', resendAvailableAt: '2026-11-10T09:01:00Z' });
  });

  it('goes on to the code screen when a code was sent moments ago', async () => {
    mockApi({ 'POST /auth/otp': problem(429, 'too_many_requests', 'Biraz bekle.', '2026-11-10T09:01:00Z') });
    await renderWithQuery(<PhoneScreen />);

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '5321234567');
    await fireEvent.press(screen.getByRole('button', { name: 'Kodu gönder' }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/kod'));
  });

  it('shows the server message when the number is locked', async () => {
    mockApi({ 'POST /auth/otp': problem(423, 'locked', 'Numaran geçici olarak kilitli.') });
    await renderWithQuery(<PhoneScreen />);

    await fireEvent.changeText(screen.getByLabelText('Cep telefonu'), '5321234567');
    await fireEvent.press(screen.getByRole('button', { name: 'Kodu gönder' }));

    expect(await screen.findByText('Numaran geçici olarak kilitli.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});
