import { getSession, setSession } from '../auth/session'
import type { Session } from './types'

/** API adresi .env dosyasındaki VITE_API_URL değişkeninden okunur. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

/** Sunucunun ProblemDetails yanıtından okunan hata. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(status: number, message: string, code: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
  /** false: oturum gerektirmeyen uç (giriş). */
  auth?: boolean
}

/** Token'ın süresi dolmadan 30 sn önce yenilenir; saat farkı ve yavaş ağ için pay. */
const REFRESH_MARGIN_MS = 30_000

let refreshing: Promise<Session | null> | null = null

async function send(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'Sunucuya ulaşılamıyor. API çalışıyor mu?')
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    const problem = (await response.json()) as { detail?: string; code?: string }
    return new ApiError(response.status, problem.detail ?? response.statusText, problem.code ?? null)
  } catch {
    return new ApiError(response.status, response.statusText || 'Beklenmeyen bir hata oluştu.')
  }
}

/** Yenileme token'ıyla yeni oturum alır. Aynı anda gelen istekler tek yenilemeyi bekler. */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= (async () => {
    const session = getSession()
    if (!session) return null
    const response = await send('/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } }, null)
    const next = response.ok ? ((await response.json()) as Session) : null
    setSession(next)
    return next
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function freshToken(): Promise<string | null> {
  const session = getSession()
  if (!session) return null
  const expiresIn = new Date(session.accessTokenExpiresAt).getTime() - Date.now()
  if (expiresIn > REFRESH_MARGIN_MS) return session.accessToken
  return (await refreshSession())?.accessToken ?? null
}

/** Oturumlu istek: token gerekirse yenilenir, 401 gelirse bir kez yenilenip tekrar denenir. */
async function authorized(path: string, options: RequestOptions): Promise<Response> {
  if (options.auth === false) return send(path, options, null)
  const token = await freshToken()
  if (!token) throw new ApiError(401, 'Oturumun sona erdi. Yeniden giriş yap.')

  const response = await send(path, options, token)
  if (response.status !== 401) return response
  const renewed = await refreshSession()
  if (!renewed) throw new ApiError(401, 'Oturumun sona erdi. Yeniden giriş yap.')
  return send(path, options, renewed.accessToken)
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await authorized(path, options)
  if (!response.ok) throw await toError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Belge dosyası gibi ikili içerik. */
export async function apiBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  const response = await authorized(path, { signal })
  if (!response.ok) throw await toError(response)
  return response.blob()
}
