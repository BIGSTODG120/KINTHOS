import { ArrowLeft, EyeOff, Flag, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { MESSAGE_REPORT_REASONS } from '../../shared/config'
import type { ModerationReport } from '../../shared/types'
import { Button, ConfirmDialog, useToast } from '../components/ui'
import { useCloseModerationReport, useHideReportedMessage, useModerationReports } from '../lib/api'

const REASON_LABEL: Record<string, string> = Object.fromEntries(MESSAGE_REPORT_REASONS.map((reason) => [reason.id, reason.label]))

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

// Signed in and admin only. The queue holds room messages that a member
// flagged. Hiding a message never deletes the report, so the record stays.
export function AdminModeration() {
  const toast = useToast()
  const reports = useModerationReports()
  const close = useCloseModerationReport()
  const hide = useHideReportedMessage()
  const [confirming, setConfirming] = useState<ModerationReport | null>(null)

  const items = reports.data?.items ?? []

  const onClose = (report: ModerationReport) =>
    close.mutate(report.id, {
      onSuccess: () => toast('Report closed'),
      onError: (error) => toast(error instanceof Error ? error.message : 'Could not close the report', 'danger'),
    })

  const onHide = (report: ModerationReport) =>
    hide.mutate(report.id, {
      onSuccess: () => {
        setConfirming(null)
        toast('Message hidden from the room')
      },
      onError: (error) => {
        setConfirming(null)
        toast(error instanceof Error ? error.message : 'Could not hide the message', 'danger')
      },
    })

  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-5 py-8 md:px-6 md:py-10">
        <Link to="/settings" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Settings
        </Link>
        <h1 className="mt-4 text-[24px] font-semibold tracking-[-0.02em]">Moderation</h1>
        <p className="mt-2 max-w-[60ch] text-[13.5px] leading-relaxed text-muted">
          This queue holds group room messages that a member flagged. A report never changes the room by itself. Read the message, then hide it or close the report.
        </p>

        <nav aria-label="Admin" className="mt-4 flex flex-wrap gap-2 text-[13px] font-medium">
          <Link to="/admin/reviews" className="inline-flex h-8 items-center rounded-tile bg-surface px-2.5 text-muted hover:text-fg">
            Resource ledger
          </Link>
          <Link to="/admin/supporters" className="inline-flex h-8 items-center rounded-tile bg-surface px-2.5 text-muted hover:text-fg">
            Peer supporters
          </Link>
        </nav>

        <div className="mt-6 flex items-center gap-2 text-[12.5px] text-faint">
          <ShieldCheck className="size-4" />
          {reports.data ? `${items.length} open ${items.length === 1 ? 'report' : 'reports'}` : 'Loading the queue'}
        </div>

        {reports.error && (
          <p className="mt-3 rounded-card border border-warning/40 bg-warning-soft p-3 text-[13px] text-warning">
            {reports.error instanceof Error ? reports.error.message : 'Could not load the queue.'}
          </p>
        )}

        {!reports.isLoading && !reports.error && items.length === 0 && (
          <div className="mt-3 rounded-card border border-line bg-surface-2/60 p-5">
            <p className="flex items-center gap-2 text-[14px] text-fg">
              <Flag className="size-4 text-faint" /> Nothing is waiting.
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              A flagged group room message appears here. Until a member flags one, this queue stays empty.
            </p>
          </div>
        )}

        <ul className="mt-3 space-y-3">
          {items.map((report) => (
            <li key={report.id} className="rounded-card border border-line bg-surface p-4 shadow-card">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[14.5px] font-semibold">{report.roomName ?? 'Room removed'}</h2>
                <span className="text-[12px] text-faint">{when(report.createdAt)}</span>
              </div>
              <p className="mt-1 text-[12.5px] text-muted">
                <span className="font-medium text-warning">{REASON_LABEL[report.reason] ?? report.reason}</span>
                {report.author ? ` · written by ${report.author}` : ''}
              </p>
              <blockquote className="mt-2 border-l-2 border-line-strong pl-3 text-[13.5px] leading-relaxed text-fg">{report.excerpt}</blockquote>
              {report.details && <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{report.details}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="danger" onClick={() => setConfirming(report)}>
                  <EyeOff className="size-3.5" />
                  Hide message
                </Button>
                <Button size="sm" loading={close.isPending} onClick={() => onClose(report)}>
                  Close report
                </Button>
              </div>
            </li>
          ))}
        </ul>

        <ConfirmDialog
          open={Boolean(confirming)}
          onClose={() => setConfirming(null)}
          title="Hide this message?"
          description={
            confirming
              ? `The message leaves ${confirming.roomName ?? 'the room'} for everyone. The report stays on record and is closed at the same time.`
              : ''
          }
          confirmLabel="Hide message"
          loading={hide.isPending}
          onConfirm={() => confirming && onHide(confirming)}
        />
      </div>
    </div>
  )
}
