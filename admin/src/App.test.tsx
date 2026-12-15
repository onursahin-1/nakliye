import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import App from './App'
import { setSession } from './auth/session'
import { mockApi, renderWithQuery, sampleAdminSummary, sampleSession, sampleSummary } from './test/helpers'

describe('App', () => {
  it('asks for sign-in when there is no session', () => {
    renderWithQuery(<App />)

    expect(screen.getByRole('heading', { name: 'Yönetici girişi' })).toBeInTheDocument()
  })

  it('shows the queue with the pending count after sign-in', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [sampleSummary()] } })

    renderWithQuery(<App />)

    expect(await screen.findByRole('heading', { name: 'Onay bekleyen başvurular' })).toBeInTheDocument()
    expect(await screen.findByText('Mehmet Demir')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Başvurular/ })).toHaveTextContent('1')
  })

  it('returns to sign-in when signing out', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/summary': { body: sampleAdminSummary() }, 'GET /admin/applications': { body: [] }, 'POST /auth/logout': { status: 204 } })
    renderWithQuery(<App />)

    screen.getByRole('button', { name: 'Çıkış' }).click()

    expect(await screen.findByRole('heading', { name: 'Yönetici girişi' })).toBeInTheDocument()
  })
})
