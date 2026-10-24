import { useApiHealth } from './features/system/useApiHealth'

function HealthBadge() {
  const health = useApiHealth()

  if (health.isPending) return <span className="badge">Sunucu kontrol ediliyor…</span>
  if (health.isError || !health.data) {
    return <span className="badge badge-bad">Sunucuya ulaşılamıyor</span>
  }
  return <span className="badge badge-good">Sunucu ve veritabanı hazır</span>
}

const SECTIONS = [
  {
    title: 'Onay bekleyen hesaplar',
    useCase: 'UC-08',
    empty: 'Onay bekleyen hesap yok.',
  },
  {
    title: 'Açık itirazlar',
    useCase: 'UC-14',
    empty: 'Açık itiraz yok.',
  },
] as const

export default function App() {
  return (
    <div className="page">
      <header className="header">
        <h1>Nakliye · Yönetici Paneli</h1>
        <HealthBadge />
      </header>
      <main className="sections">
        {SECTIONS.map((section) => (
          <section key={section.useCase} className="card" aria-labelledby={section.useCase}>
            <h2 id={section.useCase}>
              {section.title} <small>{section.useCase}</small>
            </h2>
            <p className="empty">{section.empty}</p>
          </section>
        ))}
      </main>
    </div>
  )
}
