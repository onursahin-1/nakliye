import type { ReactNode } from 'react'

import { ChevronLeftIcon } from './icons'

type Props = {
  /** Başlığın üstündeki küçük satır (tarih ya da bağlam). */
  kicker?: ReactNode
  title: ReactNode
  lead?: ReactNode
  /** Geri bağlantısı: adres ve ekran okuyucu etiketi. */
  back?: { href: string; label: string }
  /** Başlığın solundaki yuvarlak baş harfler. */
  avatar?: string
  /** Başlığın sağındaki düğmeler ya da rozet. */
  actions?: ReactNode
  children?: ReactNode
}

/** Sayfanın koyu başlığı (tasarım: B3 "koyu bilet"); altına bilet şeridi ya da arama gelebilir. */
export function PageHero({ kicker, title, lead, back, avatar, actions, children }: Props) {
  return (
    <header className="hero">
      <div className="hero-top">
        {back ? (
          <a className="hero-back" href={back.href} aria-label={back.label}>
            <ChevronLeftIcon size={20} />
          </a>
        ) : null}
        {avatar ? (
          <span className="hero-avatar" aria-hidden="true">
            {avatar}
          </span>
        ) : null}
        <div className="hero-text">
          {kicker ? <p className="hero-kicker">{kicker}</p> : null}
          <h1>{title}</h1>
          {lead ? <p className="hero-lead">{lead}</p> : null}
        </div>
        {actions ? <div className="hero-actions">{actions}</div> : null}
      </div>
      {children}
    </header>
  )
}

export type Stat = { label: string; value: ReactNode; sub?: ReactNode; highlight?: boolean }

/** Koyu başlıktaki bölmeli bilet şeridi; vurgulanan bölme sarı koçan olur. */
export function StatStrip({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <dl className="stat-strip" aria-label={label}>
      {stats.map((stat) => (
        <div key={stat.label} className={stat.highlight ? 'stat stat-highlight' : 'stat'}>
          <dt>{stat.label}</dt>
          <dd>
            <span className="stat-value">{stat.value}</span>
            {stat.sub ? <span className="stat-sub">{stat.sub}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}
