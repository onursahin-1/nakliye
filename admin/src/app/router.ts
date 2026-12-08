import { useSyncExternalStore } from 'react'

/**
 * Basit adres tabanlı yönlendirme. Panelin birkaç ekranı olduğu için ayrı bir yönlendirme
 * kütüphanesine gerek yok; tarayıcının geri tuşu ve yer imleri çalışır.
 *   #/                    onay kuyruğu
 *   #/basvuru/:id         başvuru inceleme
 *   #/kullanicilar        kullanıcı listesi
 *   #/kullanici/:id       kullanıcı hesabı
 */
export type Route =
  | { name: 'queue' }
  | { name: 'review'; userId: string }
  | { name: 'users' }
  | { name: 'user'; userId: string }

const ID = '([0-9a-f-]{36})'
const REVIEW = new RegExp(`^#/basvuru/${ID}$`, 'i')
const USER = new RegExp(`^#/kullanici/${ID}$`, 'i')

export function parseRoute(hash: string): Route {
  const review = REVIEW.exec(hash)
  if (review) return { name: 'review', userId: review[1] }
  const user = USER.exec(hash)
  if (user) return { name: 'user', userId: user[1] }
  if (hash === '#/kullanicilar') return { name: 'users' }
  return { name: 'queue' }
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'review':
      return `#/basvuru/${route.userId}`
    case 'users':
      return '#/kullanicilar'
    case 'user':
      return `#/kullanici/${route.userId}`
    default:
      return '#/'
  }
}

/** Üst menüde hangi bölümün seçili görüneceği. */
export function sectionOf(route: Route): 'applications' | 'users' {
  return route.name === 'users' || route.name === 'user' ? 'users' : 'applications'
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
