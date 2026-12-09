import type { ReactNode } from 'react'

import { authApi, maskPhone } from '../auth/authApi'
import type { Section } from './router'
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

const navClass = (on: boolean) => (on ? 'nav-item nav-item-active' : 'nav-item')

/** Oturum açıkken üst çubuk ve içerik. */
export function Layout({ phone, pendingCount, disputeCount, section, children }: Props) {
  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <nav aria-label="Bölümler" className="nav">
          <a href="#/" className={navClass(section === 'applications')} aria-current={section === 'applications' ? 'page' : undefined}>
            Başvurular
            {pendingCount ? <span className="count">{pendingCount}</span> : null}
          </a>
          <a href="#/kullanicilar" className={navClass(section === 'users')} aria-current={section === 'users' ? 'page' : undefined}>
            Kullanıcılar
          </a>
          <a href="#/itirazlar" className={navClass(section === 'disputes')} aria-current={section === 'disputes' ? 'page' : undefined}>
            İtirazlar
            {disputeCount ? <span className="count">{disputeCount}</span> : null}
          </a>
        </nav>
        <span className="spacer" />
        <span className="muted">{maskPhone(phone)}</span>
        <button type="button" className="button-secondary" onClick={() => void authApi.signOut()}>
          Çıkış
        </button>
      </header>
      <main className="content">{children}</main>
    </div>
  )
}
