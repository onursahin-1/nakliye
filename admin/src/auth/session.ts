import { useSyncExternalStore } from 'react'

import type { Session } from '../api/types'

/**
 * Yönetici oturumu. Sekme kapanınca silinsin diye sessionStorage'da tutulur
 * (localStorage'daki token sekmeler ve günler arasında kalırdı). Oturum sunucuda en fazla 12 saattir.
 */
const STORAGE_KEY = 'nakliye.admin.session'

type Listener = () => void

let current: Session | null = readStored()
const listeners = new Set<Listener>()

function readStored(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function persist(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Depolama kapalıysa oturum yalnızca bellekte kalır; sayfa yenilenince yeniden giriş istenir.
  }
}

export function getSession(): Session | null {
  return current
}

export function setSession(session: Session | null) {
  current = session
  persist(session)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSession, getSession)
}
