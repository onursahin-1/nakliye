import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
}

function mockFetch(ok: boolean, body: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok,
      status: ok ? 200 : 503,
      statusText: ok ? 'OK' : 'Service Unavailable',
      text: () => Promise.resolve(body),
    }),
  )
}

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the admin sections for UC-08 and UC-14', () => {
    mockFetch(true, 'Healthy')
    renderApp()

    expect(screen.getByRole('heading', { name: /Onay bekleyen hesaplar/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Açık itirazlar/ })).toBeInTheDocument()
  })

  it('shows that the server is ready', async () => {
    mockFetch(true, 'Healthy')
    renderApp()

    expect(await screen.findByText('Sunucu ve veritabanı hazır')).toBeInTheDocument()
  })

  it('shows an error when the server is unreachable', async () => {
    mockFetch(false, 'Unhealthy')
    renderApp()

    expect(await screen.findByText('Sunucuya ulaşılamıyor')).toBeInTheDocument()
  })
})
