import { useSyncExternalStore } from 'react'

/**
 * Basit adres tabanlı yönlendirme (#/ ve #/basvuru/:id). Panel iki ekrandan oluştuğu için
 * ayrı bir yönlendirme kütüphanesine gerek yok; tarayıcının geri tuşu ve yer imleri çalışır.
 */
export type Route = { name: 'queue' } | { name: 'review'; userId: string }

export function parseRoute(hash: string): Route {
  const match = /^#\/basvuru\/([0-9a-f-]{36})$/i.exec(hash)
  return match ? { name: 'review', userId: match[1] } : { name: 'queue' }
}

export function hrefFor(route: Route): string {
  return route.name === 'review' ? `#/basvuru/${route.userId}` : '#/'
}

export function navigate(route: Route) {
  window.location.hash = hrefFor(route)
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

const readHash = () => window.location.hash

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, readHash, () => ''))
}
