import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { OfflineHelp } from './components/Offline'
import { Shell } from './components/Shell'
import { Spinner, ToastProvider } from './components/ui'
import { ApiError, useMe } from './lib/api'
import { AdminModeration } from './pages/AdminModeration'
import { AdminMonitor } from './pages/AdminMonitor'
import { AdminReviews } from './pages/AdminReviews'
import { AdminSupporters } from './pages/AdminSupporters'
import { Chat } from './pages/Chat'
import { Landing } from './pages/Landing'
import { Privacy } from './pages/Privacy'
import { Resources } from './pages/Resources'
import { Room, RoomJoin } from './pages/Room'
import { Rooms } from './pages/Rooms'
import { Supporters } from './pages/Supporters'
import { Terms } from './pages/Terms'
import { Settings } from './pages/Settings'
import { SetupNeeded, SignIn } from './pages/SignIn'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } } })

function Gate() {
  const me = useMe()
  if (me.isLoading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    )
  }
  if (me.error instanceof ApiError && me.error.status === 401) return <SignIn />
  if (me.error) {
    const setup = me.error instanceof ApiError && me.error.code === 'database_missing'
    const message = me.error instanceof ApiError ? me.error.message : 'The server did not answer. Check that it is running, then try again.'
    return <SetupNeeded message={message} setup={setup} onRetry={() => void me.refetch()} retrying={me.isFetching} />
  }
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="app" element={<Chat />} />
        <Route path="c/:id" element={<Chat />} />
        <Route path="settings" element={<Settings />} />
        <Route path="rooms" element={<Rooms />} />
        <Route path="rooms/join/:code" element={<RoomJoin />} />
        <Route path="rooms/:id" element={<Room />} />
        <Route path="admin/reviews" element={<AdminReviews />} />
        <Route path="admin/moderation" element={<AdminModeration />} />
        <Route path="admin/supporters" element={<AdminSupporters />} />
        <Route path="admin/monitor" element={<AdminMonitor />} />
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  )
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BrowserRouter>
          {/* Above every route: 988 and 911 work with no network. */}
          <OfflineHelp />
          <Routes>
            {/* Public: the explanation, resources and crisis help. */}
            <Route path="/" element={<Landing />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/supporters" element={<Supporters />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            {/* Signed in: the chat app. */}
            <Route path="/*" element={<Gate />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
