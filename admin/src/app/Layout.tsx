import type { ReactNode } from 'react'

import { authApi, maskPhone } from '../auth/authApi'
import { ShieldIcon } from '../ui/icons'

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <ShieldIcon />
      </span>
      <span className="brand-name">Nakliye · Yönetim</span>
    </span>
  )
}

type Props = { phone: string; pendingCount: number | null; children: ReactNode }

/** Oturum açıkken üst çubuk ve içerik. */
export function Layout({ phone, pendingCount, children }: Props) {
  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <nav aria-label="Bölümler" className="nav">
          <a href="#/" className="nav-item nav-item-active">
            Başvurular
            {pendingCount ? <span className="count">{pendingCount}</span> : null}
          </a>
          <span className="nav-item nav-item-soon">İtirazlar · yakında</span>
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
