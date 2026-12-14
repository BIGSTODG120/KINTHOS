import { Phone, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

/**
 * The offline crisis bar. It sits above every page, public or signed in, and
 * appears the moment the browser reports no network. The two numbers are plain
 * phone links, so they work with no server, no account and no data.
 */
export function OfflineHelp() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)

  useEffect(() => {
    const down = () => setOffline(true)
    const up = () => setOffline(false)
    window.addEventListener('offline', down)
    window.addEventListener('online', up)
    return () => {
      window.removeEventListener('offline', down)
      window.removeEventListener('online', up)
    }
  }, [])

  if (!offline) return null

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-[70] border-b border-warning/40 bg-surface shadow-pop">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:px-4">
        <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-medium text-warning sm:mr-auto">
          <WifiOff className="size-4 shrink-0" />
          <span className="truncate">You are offline. These lines still work.</span>
        </span>
        <div className="flex gap-2">
          <a
            href="tel:988"
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-control bg-warning px-3.5 text-[13.5px] font-semibold text-ink-soft sm:flex-none"
          >
            <Phone className="size-3.5" />
            Call 988
          </a>
          <a
            href="tel:911"
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-control border border-warning/60 px-3.5 text-[13.5px] font-semibold text-warning sm:flex-none"
          >
            <Phone className="size-3.5" />
            Call 911
          </a>
        </div>
      </div>
    </div>
  )
}
