import { Layout } from './app/Layout'
import { sectionOf, useRoute, type Route } from './app/router'
import { LoginPage } from './auth/LoginPage'
import { useSession } from './auth/session'
import { UserPage } from './features/accounts/UserPage'
import { UsersPage } from './features/accounts/UsersPage'
import { useDisputes } from './features/disputes/api'
import { DisputePage } from './features/disputes/DisputePage'
import { DisputesPage } from './features/disputes/DisputesPage'
import { useQueue } from './features/review/api'
import { QueuePage } from './features/review/QueuePage'
import { ReviewPage } from './features/review/ReviewPage'

/** Yönetici paneli: oturum yoksa giriş; varsa onay kuyruğu (UC-08), hesap yönetimi ve itirazlar (UC-14). */
export default function App() {
  const session = useSession()
  if (!session) return <LoginPage />
  return <SignedIn phone={session.user.phone} adminId={session.user.id} />
}

function Page({ route, adminId }: { route: Route; adminId: string }) {
  switch (route.name) {
    case 'review':
      return <ReviewPage userId={route.userId} />
    case 'users':
      return <UsersPage />
    case 'user':
      return <UserPage userId={route.userId} adminId={adminId} />
    case 'disputes':
      return <DisputesPage />
    case 'dispute':
      return <DisputePage jobId={route.jobId} />
    default:
      return <QueuePage />
  }
}

function SignedIn({ phone, adminId }: { phone: string; adminId: string }) {
  const route = useRoute()
  const queue = useQueue()
  const disputes = useDisputes()
  return (
    <Layout phone={phone} pendingCount={queue.data?.length ?? null} disputeCount={disputes.data?.length ?? null} section={sectionOf(route)}>
      <Page route={route} adminId={adminId} />
    </Layout>
  )
}
