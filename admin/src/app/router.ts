import { useSyncExternalStore } from 'react'

/**
 * Basit adres tabanlı yönlendirme. Panelin birkaç ekranı olduğu için ayrı bir yönlendirme
 * kütüphanesine gerek yok; tarayıcının geri tuşu ve yer imleri çalışır.
 *   #/                    onay kuyruğu
 *   #/basvuru/:id         başvuru inceleme
 *   #/kullanicilar        kullanıcı listesi
 *   #/kullanici/:id       kullanıcı hesabı
 *   #/itirazlar           itiraz kuyruğu (UC-14)
 *   #/itiraz/:jobId       itiraz inceleme ve karar
 */
export type Route =
  | { name: 'queue' }
  | { name: 'review'; userId: string }
  | { name: 'users' }
  | { name: 'user'; userId: string }
  | { name: 'disputes' }
  | { name: 'dispute'; jobId: string }

const ID = '([0-9a-f-]{36})'
const REVIEW = new RegExp(`^#/basvuru/${ID}$`, 'i')
const USER = new RegExp(`^#/kullanici/${ID}$`, 'i')
const DISPUTE = new RegExp(`^#/itiraz/${ID}$`, 'i')

export function parseRoute(hash: string): Route {
  const review = REVIEW.exec(hash)
  if (review) return { name: 'review', userId: review[1] }
  const user = USER.exec(hash)
  if (user) return { name: 'user', userId: user[1] }
  if (hash === '#/kullanicilar') return { name: 'users' }
  const dispute = DISPUTE.exec(hash)
  if (dispute) return { name: 'dispute', jobId: dispute[1] }
  if (hash === '#/itirazlar') return { name: 'disputes' }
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
    case 'disputes':
      return '#/itirazlar'
    case 'dispute':
      return `#/itiraz/${route.jobId}`
    default:
      return '#/'
  }
}

/** Üst menüde hangi bölümün seçili görüneceği. */
export type Section = 'applications' | 'users' | 'disputes'

export function sectionOf(route: Route): Section {
  if (route.name === 'users' || route.name === 'user') return 'users'
  if (route.name === 'disputes' || route.name === 'dispute') return 'disputes'
  return 'applications'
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
