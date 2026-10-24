import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { HomeScreen } from '@/features/home/HomeScreen';
import { useSessionStore } from '@/stores/sessionStore';

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function mockFetch(ok: boolean, body: string) {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 503,
    statusText: ok ? 'OK' : 'Service Unavailable',
    text: () => Promise.resolve(body),
  }) as unknown as typeof fetch;
}

describe('HomeScreen', () => {
  afterEach(() => {
    useSessionStore.getState().reset();
    jest.restoreAllMocks();
  });

  it('shows that the server is ready when the health check is healthy', async () => {
    mockFetch(true, 'Healthy');

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Sunucu ve veritabanı hazır')).toBeTruthy();
  });

  it('shows an error when the server is unreachable', async () => {
    mockFetch(false, 'Unhealthy');

    await renderWithQuery(<HomeScreen />);

    expect(await screen.findByText('Sunucuya ulaşılamıyor')).toBeTruthy();
  });

  it('stores the selected role', async () => {
    mockFetch(true, 'Healthy');
    await renderWithQuery(<HomeScreen />);

    await fireEvent.press(screen.getByText('Şoförüm'));

    expect(useSessionStore.getState().role).toBe('driver');
  });
});
