import { apiRequest } from '../api/client'
import type { OtpRequested, Session } from '../api/types'
import { getSession, setSession } from './session'

/** "532 418 27 90" → "+905324182790". Türkiye cep numarası değilse null. */
export function toE164(input: string): string | null {
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('90')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return /^5\d{9}$/.test(digits) ? `+90${digits}` : null
}

/** +905324182790 → +90 532 418 27 90 */
export function formatPhone(phone: string): string {
  const m = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone)
  return m ? `+90 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone
}

/** +905324182790 → +90 532 *** ** 90 */
export function maskPhone(phone: string): string {
  const m = /^\+90(\d{3})\d{5}(\d{2})$/.exec(phone)
  return m ? `+90 ${m[1]} *** ** ${m[2]}` : phone
}

export const authApi = {
  requestCode: (phone: string) => apiRequest<OtpRequested>('/auth/otp', { method: 'POST', body: { phone }, auth: false }),

  /** Numara yönetici değilse sunucu 403 döner ve oturum açılmaz. */
  async verifyAdmin(phone: string, code: string): Promise<Session> {
    const session = await apiRequest<Session>('/admin/auth/otp/verify', { method: 'POST', body: { phone, code }, auth: false })
    setSession(session)
    return session
  },

  async signOut() {
    const session = getSession()
    setSession(null)
    if (!session) return
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST', body: { refreshToken: session.refreshToken }, auth: false })
    } catch {
      // Sunucuya ulaşılamasa da yerel oturum silindi; token en geç süresi dolunca geçersizleşir.
    }
  },
}
