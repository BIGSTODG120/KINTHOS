import { Badge, Spinner } from '../components/ui'
import { useMonitor } from '../lib/api'

const when = (at: number | null) => (at ? new Date(at).toLocaleString() : 'None yet')

/** Moderator status page. Counters reset when the worker restarts. */
export function AdminMonitor() {
  const { data, isLoading, error } = useMonitor()
  if (isLoading) {
    return (
      <div className="grid flex-1 place-items-center">
        <Spinner />
      </div>
    )
  }
  if (error || !data) {
    return (
      <div className="mx-auto w-full max-w-[720px] px-5 py-8">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Status</h1>
        <p className="mt-3 text-[14px] text-muted">Could not read the status. Try again in a moment.</p>
      </div>
    )
  }

  const rows = [
    { label: 'Database', value: data.database === 'ok' ? 'Reachable' : data.database === 'missing' ? 'Not attached' : 'Error', ok: data.database === 'ok' },
    { label: 'AI key', value: data.ai ? `Set for ${data.aiProvider === 'groq' ? 'Groq' : 'FreeBuff'}` : 'Not set', ok: data.ai },
    { label: 'Sign in', value: data.auth === 'freebuff' ? 'Sign in with FreeBuff' : data.auth === 'development' ? 'Local development user' : 'Off', ok: data.auth !== 'off' },
  ]

  const counts = [
    { label: 'Conversations', value: data.counts.conversations },
    { label: 'Messages', value: data.counts.messages },
    { label: 'Rooms', value: data.counts.rooms },
    { label: 'Room messages', value: data.counts.roomMessages },
    { label: 'Moderation reports', value: data.counts.moderationReports },
    { label: 'Resource reports', value: data.counts.resourceReports },
    { label: 'Supporters', value: data.counts.supporters },
    { label: 'Resource entries', value: data.counts.resources },
  ]

  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[720px] px-5 py-8 md:px-6 md:py-10">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Status</h1>
        <p className="mt-1 text-[13px] text-faint">One worker instance. Counters reset when it restarts.</p>

        <ul className="mt-6 divide-y divide-line rounded-card bg-surface shadow-card">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[13.5px] font-medium">{row.label}</span>
              <span className="flex items-center gap-2 text-[13px] text-muted">
                {row.value}
                <Badge tone={row.ok ? 'success' : 'warning'}>{row.ok ? 'OK' : 'Check'}</Badge>
              </span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-[13.5px] font-medium">Server errors</span>
            <span className="text-[13px] text-muted">{data.errors}</span>
          </li>
          <li className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-[13.5px] font-medium">Last error</span>
            <span className="max-w-[60%] truncate text-right text-[13px] text-muted">
              {data.lastErrorAt ? `${when(data.lastErrorAt)} · ${data.lastErrorPath ?? ''}` : 'None since start'}
            </span>
          </li>
          <li className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-[13.5px] font-medium">Started</span>
            <span className="text-[13px] text-muted">{when(data.startedAt)}</span>
          </li>
        </ul>

        <h2 className="mt-8 text-[13.5px] font-semibold">Rows</h2>
        <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
          {counts.map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[13.5px] text-muted">{row.label}</span>
              <span className="text-[13.5px] font-medium">{row.value}</span>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-[12.5px] leading-relaxed text-faint">
          Errors also go to the worker log as one JSON line each: time, path and message. No key, no user id and no message
          text is written. This page does not measure uptime or response time.
        </p>
      </div>
    </div>
  )
}
