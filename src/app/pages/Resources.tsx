import { ArrowLeft, Check, ExternalLink, Flag, LifeBuoy, Phone, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { NATIONAL_RESOURCES, REVIEWED_ON, stateResources, type Resource } from '../../shared/resources'
import { STATES, stateName } from '../../shared/states'
import { Logo } from '../components/Shell'
import { Button, Dialog, useToast } from '../components/ui'
import { usePublicResources, useReportResource } from '../lib/api'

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
  const [reporting, setReporting] = useState<Resource | null>(null)
  const [reason, setReason] = useState('wrong_number')
  const [details, setDetails] = useState('')
  const report = useReportResource()
  const toast = useToast()
  const closeReport = () => {
    setReporting(null)
    setReason('wrong_number')
    setDetails('')
  }
  const sendReport = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!reporting) return
    try {
      await report.mutateAsync({ id: reporting.id, reason, details })
      toast('Thank you. A reviewer will check this entry.')
      closeReport()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not send the report', 'danger')
    }
  }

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
                    <ResourceActions resource={r} onReport={() => setReporting(r)} />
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
              <ResourceActions resource={r} onReport={() => setReporting(r)} />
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
          A wrong number matters. Use Report on a card and a reviewer will check it. A report never changes an entry by itself.
        </p>
      </main>

      <Dialog
        open={Boolean(reporting)}
        onClose={closeReport}
        title="Report a problem"
        description={reporting ? `${reporting.name}. This goes to a reviewer. It does not change the entry.` : undefined}
        footer={
          <>
            <Button onClick={closeReport}>Cancel</Button>
            <Button variant="primary" type="submit" form="report-form" loading={report.isPending}>
              Send report
            </Button>
          </>
        }
      >
        <form id="report-form" onSubmit={sendReport} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">What is wrong?</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-[13.5px] text-fg focus:border-accent/60 focus:outline-none">
              <option value="wrong_number">The number is wrong</option>
              <option value="wrong_hours">The hours are wrong</option>
              <option value="page_moved">The official page moved</option>
              <option value="closed">The service closed</option>
              <option value="other">Something else</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">
              Details {reason === 'other' ? '' : '(optional)'}
            </span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="What did you see?"
              className="w-full rounded-control border border-line-strong bg-surface p-3 text-[13.5px] text-fg placeholder:text-faint focus:border-accent/60 focus:outline-none"
            />
          </label>
          <p className="text-[12px] leading-relaxed text-faint">Do not include personal details. This form is not for emergencies. Call 988.</p>
        </form>
      </Dialog>
    </div>
  )
}

function ResourceActions({ resource, onReport }: { resource: (typeof NATIONAL_RESOURCES)[number]; onReport?: () => void }) {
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
      {onReport && (
        <button type="button" onClick={onReport} className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-faint hover:bg-surface-2 hover:text-fg">
          <Flag className="size-3.5" />
          Report
        </button>
      )}
    </div>
  )
}
