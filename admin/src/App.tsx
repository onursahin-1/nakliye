import { Layout } from './app/Layout'
import { useRoute } from './app/router'
import { LoginPage } from './auth/LoginPage'
import { useSession } from './auth/session'
import { useQueue } from './features/review/api'
import { QueuePage } from './features/review/QueuePage'
import { ReviewPage } from './features/review/ReviewPage'

/** Yönetici paneli: oturum yoksa giriş, varsa onay kuyruğu (UC-08). İtirazlar (UC-14) sonraki sprintte. */
export default function App() {
  const session = useSession()
  if (!session) return <LoginPage />
  return <SignedIn phone={session.user.phone} />
}

function SignedIn({ phone }: { phone: string }) {
  const route = useRoute()
  const queue = useQueue()
  return (
    <Layout phone={phone} pendingCount={queue.data?.length ?? null}>
      {route.name === 'review' ? <ReviewPage userId={route.userId} /> : <QueuePage />}
    </Layout>
  )
}
