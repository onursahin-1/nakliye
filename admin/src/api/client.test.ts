import { describe, expect, it, vi } from 'vitest'

import { getSession, setSession } from '../auth/session'
import { mockApi, sampleSession } from '../test/helpers'
import { ApiError, apiRequest } from './client'

describe('apiRequest', () => {
  it('sends the access token', async () => {
    setSession(sampleSession())
    const fetchMock = mockApi({ 'GET /admin/applications': { body: [] } })

    await apiRequest('/admin/applications')

    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer access-1')
  })

  it('refreshes an expiring token before the request', async () => {
    setSession(sampleSession({ accessTokenExpiresAt: new Date(Date.now() + 5_000).toISOString() }))
    const fetchMock = mockApi({
      'POST /auth/refresh': { body: sampleSession({ accessToken: 'access-2', refreshToken: 'refresh-2' }) },
      'GET /admin/applications': { body: [] },
    })

    await apiRequest('/admin/applications')

    expect(getSession()?.refreshToken).toBe('refresh-2')
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer access-2')
  })

  it('retries once after 401 with a refreshed token', async () => {
    setSession(sampleSession())
    let calls = 0
    mockApi({
      'POST /auth/refresh': { body: sampleSession({ accessToken: 'access-2' }) },
      'GET /admin/applications': () => (++calls === 1 ? { status: 401, body: {} } : { body: ['ok'] }),
    })

    await expect(apiRequest('/admin/applications')).resolves.toEqual(['ok'])
  })

  it('signs out when the refresh token is no longer valid', async () => {
    setSession(sampleSession())
    mockApi({ 'POST /auth/refresh': { status: 401, body: {} }, 'GET /admin/applications': { status: 401, body: {} } })

    await expect(apiRequest('/admin/applications')).rejects.toMatchObject({ status: 401 })
    expect(getSession()).toBeNull()
  })

  it('turns ProblemDetails into ApiError with code', async () => {
    setSession(sampleSession())
    mockApi({ 'GET /admin/applications': { status: 403, body: { detail: 'Yetki yok.', code: 'forbidden' } } })

    const error = await apiRequest('/admin/applications').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 403, message: 'Yetki yok.', code: 'forbidden' })
  })

  it('explains when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(apiRequest('/auth/otp', { method: 'POST', body: {}, auth: false })).rejects.toMatchObject({
      status: 0,
      message: 'Sunucuya ulaşılamıyor. API çalışıyor mu?',
    })
  })

  it('requires a session for authorized requests', async () => {
    mockApi({})

    await expect(apiRequest('/admin/applications')).rejects.toMatchObject({ status: 401 })
  })
})
