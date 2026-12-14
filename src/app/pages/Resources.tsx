import { ArrowLeft, Check, ExternalLink, LifeBuoy, Phone, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { NATIONAL_RESOURCES, REVIEWED_ON, stateResources, type Resource } from '../../shared/resources'
import { STATES, stateName } from '../../shared/states'
import { Logo } from '../components/Shell'
import { usePublicResources } from '../lib/api'

// Public. No sign in, because someone in a bad moment should not have to make
// an account to read a phone number. Every entry carries its review date.
export function Resources() {
  const [code, setCode] = useState('')
  const remote = usePublicResources()
  // The ledger is the source of truth. Before it answers, or offline, the page
  // shows the bundled copy and says which one it is showing.
  const live = remote.data
  const national = live?.national.length ? live.national : NATIONAL_RESOURCES
  const local: (Resource & { reviewer?: string })[] = code ? (live ? (live.states[code] ?? []) : stateResources(code)) : []
  const label = code ? stateName(code) : ''
  const lastReview = live?.lastReview ?? REVIEWED_ON

  return (
    <div className="min-h-dvh">
      <header className="relative z-20 mx-auto flex h-16 w-full max-w-[880px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo to="/" />
        <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-muted hover:bg-surface hover:text-fg">
          <ArrowLeft className="size-4" />
          Back
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[880px] px-5 pb-20 pt-4 sm:px-8">
        <h1 className="max-w-[20ch] text-balance text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">Find help near you</h1>
        <p className="mt-3 max-w-[62ch] text-[15.5px] leading-relaxed text-muted">
          Pick your state. Reviewed local services appear here after a person checks them. Until then you get the national set, which works from anywhere in the United States.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1">
            <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Your state</span>
            <select
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-[14.5px] text-fg focus:border-accent/60 focus:outline-none"
            >
              <option value="">Choose a state or DC</option>
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[12.5px] text-faint sm:pb-3">Last review: {lastReview}</p>
        </div>

        {code && (
          <section aria-live="polite" className="mt-6">
            {local.length > 0 ? (
              <ul className="space-y-3">
                {local.map((r) => (
                  <li key={r.id} className="rounded-card border border-line bg-surface p-5">
                    <h2 className="text-[16.5px] font-semibold">{r.name}</h2>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{r.what}</p>
                    <p className="mt-2 text-[13px] text-faint">{r.hours}</p>
                    {r.reviewer && <p className="mt-1 text-[12px] text-faint">Checked by {r.reviewer} on {r.reviewed}</p>}
                    <ResourceActions resource={r} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-card border border-line bg-surface-2/60 p-5">
                <p className="text-[14.5px] text-fg">
                  No local resources for <strong>{label}</strong> are reviewed yet.
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                  Nothing is better than an unchecked list, so the app shows the national set below. Local entries appear only after someone checks the official page, the number and the hours.
                </p>
              </div>
            )}
          </section>
        )}

        <h2 className="mt-10 text-[13px] font-semibold uppercase tracking-[0.16em] text-faint">National, works anywhere in the US</h2>
        {!live && (
          <p className="mt-2 text-[12.5px] text-faint">
            {remote.isLoading ? 'Loading the reviewed list…' : 'The reviewed list is offline. Showing the copy bundled with the app.'}
          </p>
        )}
        <ul className="mt-4 space-y-3">
          {national.map((r) => (
            <li key={r.id} className="rounded-card border border-line bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[16.5px] font-semibold">{r.name}</h3>
                <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
                  <Check className="size-3.5" />
                  Reviewed {r.reviewed}
                </span>
              </div>
              <p className="mt-1.5 max-w-[62ch] text-[14px] leading-relaxed text-muted">{r.what}</p>
              <p className="mt-2 text-[13px] text-faint">{r.hours}</p>
              <ResourceActions resource={r} />
            </li>
          ))}
        </ul>

        <section className="mt-10 rounded-card border border-warning/30 bg-warning-soft p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-warning">
            <LifeBuoy className="size-4" />
            If life is in immediate danger
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-fg">
            Call 988, or call 911. This app does not contact emergency services and does not alert anyone for you.
          </p>
        </section>

        <p className="mt-8 text-[12.5px] leading-relaxed text-faint">
          A wrong number matters. The public repository and its issue tracker open at launch. Until then, no corrections channel exists, so treat each entry with the date shown.
        </p>
      </main>
    </div>
  )
}

function ResourceActions({ resource }: { resource: (typeof NATIONAL_RESOURCES)[number] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {resource.phone && (
        <a href={`tel:${resource.phone.replace(/[^0-9+]/g, '')}`} className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent px-3.5 text-[13.5px] font-semibold text-ink-soft hover:bg-[#5ce6f4]">
          <Phone className="size-3.5" />
          Call {resource.phone}
        </a>
      )}
      {resource.text && (
        <a href={`sms:${resource.text}`} className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line-strong px-3.5 text-[13.5px] font-medium text-fg hover:bg-surface-2">
          <MessageSquare className="size-3.5" />
          Text {resource.text}
        </a>
      )}
      <a href={resource.url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line-strong px-3.5 text-[13.5px] font-medium text-fg hover:bg-surface-2">
        Official site
        <ExternalLink className="size-3.5" />
      </a>
    </div>
  )
}
