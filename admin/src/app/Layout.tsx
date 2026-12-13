import type { ReactNode } from 'react'

import { authApi, maskPhone } from '../auth/authApi'
import type { Section } from './router'
import { ApplicationsIcon, ScaleIcon, UsersIcon } from '../ui/icons'
import { Logo } from '../ui/Logo'

export function Brand() {
  return (
    <span className="brand">
      <Logo size={40} />
      <span className="brand-name">
        Nakliye <span className="brand-sub">Yönetim</span>
      </span>
    </span>
  )
}

type Props = { phone: string; pendingCount: number | null; disputeCount: number | null; section: Section; children: ReactNode }

type NavItem = { section: Section; href: string; label: string; icon: ReactNode; count: number | null }

/** Oturum açıkken soldaki koyu kenar çubuğu (bölümler ve bekleyen sayılar, altta yönetici ve çıkış) ve içerik. */
export function Layout({ phone, pendingCount, disputeCount, section, children }: Props) {
  const items: NavItem[] = [
    { section: 'applications', href: '#/', label: 'Başvurular', icon: <ApplicationsIcon size={22} />, count: pendingCount },
    { section: 'users', href: '#/kullanicilar', label: 'Kullanıcılar', icon: <UsersIcon size={22} />, count: null },
    { section: 'disputes', href: '#/itirazlar', label: 'İtirazlar', icon: <ScaleIcon size={22} />, count: disputeCount },
  ]
  return (
    <div className="app">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Bölümler" className="nav">
          {items.map((item) => {
            const on = item.section === section
            return (
              <a key={item.section} href={item.href} className={on ? 'nav-item nav-item-active' : 'nav-item'} aria-current={on ? 'page' : undefined}>
                {item.icon}
                {item.label}
                {item.count ? <span className="count">{item.count}</span> : null}
              </a>
            )
          })}
        </nav>
        <div className="admin-card">
          <span className="admin-avatar" aria-hidden="true">
            Y
          </span>
          <span className="admin-who">
            <strong>Yönetici</strong>
            <span>{maskPhone(phone)}</span>
          </span>
          <button type="button" className="admin-signout" onClick={() => void authApi.signOut()}>
            Çıkış
          </button>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  )
}
