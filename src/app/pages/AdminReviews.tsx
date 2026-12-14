import { ArrowLeft, Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { STATES } from '../../shared/states'
import type { LedgerEntry } from '../../shared/types'
import { Badge, Button, ConfirmDialog, Input, useToast } from '../components/ui'
import { api, useCloseReport, useHistory, useLedger, useReports } from '../lib/api'

const empty = { scope: 'US', name: '', what: '', url: '', phone: '', text: '', hours: '', reviewer: '' }

// Signed in and admin only. Every save stamps today's date and the reviewer's
// name, so the public list always shows who checked an entry and when.
const REASON_LABEL: Record<string, string> = {
  wrong_number: 'Wrong number',
  wrong_hours: 'Wrong hours',
  page_moved: 'Page moved',
  closed: 'Service closed',
  other: 'Something else',
}

/** A check older than 90 days is due again. */
const isDue = (date: string) => Date.now() - new Date(`${date}T00:00:00Z`).getTime() > 90 * 86_400_000

export function AdminReviews() {
  const toast = useToast()
  const ledger = useLedger()
  const reports = useReports()
  const closeReport = useCloseReport()
  const [confirming, setConfirming] = useState<LedgerEntry | null>(null)
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof empty) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((old) => ({ ...old, [key]: event.target.value }))

  const startEdit = (entry: LedgerEntry) => {
    setEditing(entry.id)
    setForm({ scope: entry.scope, name: entry.name, what: entry.what, url: entry.url, phone: entry.phone ?? '', text: entry.text ?? '', hours: entry.hours, reviewer: entry.reviewer })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await api('/admin/reviews', { method: 'PUT', json: editing ? { ...form, id: editing } : form })
      toast(editing ? 'Entry updated with today’s date' : 'Entry added')
      setForm(empty)
      setEditing(null)
      await ledger.refetch()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save the entry', 'danger')
    } finally {
      setBusy(false)
    }
  }

  const retire = async (entry: LedgerEntry) => {
    try {
      await api(`/admin/reviews/${entry.id}`, { method: 'DELETE' })
      toast('Entry removed from the public list')
      setConfirming(null)
      await ledger.refetch()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not remove the entry', 'danger')
    }
  }

  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-5 py-8 md:px-6 md:py-10">
        <Link to="/settings" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Settings
        </Link>
        <h1 className="mt-4 text-[24px] font-semibold tracking-[-0.02em]">Resource ledger</h1>
        <p className="mt-2 max-w-[60ch] text-[13.5px] leading-relaxed text-muted">
          Add an entry only after you open the official page and confirm the number and the hours. The date is set to today, and the reviewer name is shown in public.
        </p>

        <form onSubmit={save} className="mt-6 space-y-3 rounded-card bg-surface p-4 shadow-card">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">State or national</span>
              <select value={form.scope} onChange={set('scope')} className="h-10 w-full rounded-tile bg-surface-2 px-3 text-[13.5px] text-fg outline-none">
                <option value="US">National (US)</option>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Name</span>
              <Input value={form.name} onChange={set('name')} placeholder="County crisis line" maxLength={120} />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">What it does</span>
            <textarea value={form.what} onChange={set('what')} rows={3} maxLength={600} className="w-full rounded-tile bg-surface-2 p-3 text-[13.5px] text-fg outline-none" placeholder="Who it helps, and what it does not do." />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Official site</span>
              <Input value={form.url} onChange={set('url')} placeholder="https://" inputMode="url" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Hours, as shown</span>
              <Input value={form.hours} onChange={set('hours')} placeholder="24 hours a day" />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Phone (optional)</span>
              <Input value={form.phone} onChange={set('phone')} placeholder="1-800-662-4357" inputMode="tel" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Text number (optional)</span>
              <Input value={form.text} onChange={set('text')} placeholder="838255" inputMode="numeric" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">Checked by</span>
              <Input value={form.reviewer} onChange={set('reviewer')} placeholder="Your name" />
            </label>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving' : editing ? 'Save and re-date' : 'Add entry'}
            </Button>
            {editing && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditing(null)
                  setForm(empty)
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>

        {(reports.data?.items.length ?? 0) > 0 && (
          <section className="mt-8">
            <h2 className="text-[13.5px] font-semibold">Open reports</h2>
            <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
              {reports.data?.items.map((report) => (
                <li key={report.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium">{report.resource_name ?? 'Removed entry'}</span>
                    <span className="mt-0.5 block text-[12px] text-warning">{REASON_LABEL[report.reason] ?? report.reason}</span>
                    {report.details && <span className="mt-1 block text-[12.5px] leading-relaxed text-muted">{report.details}</span>}
                  </span>
                  <Button size="sm" loading={closeReport.isPending} onClick={() => closeReport.mutate(report.id, { onError: () => toast('Could not close the report', 'danger') })}>
                    Mark fixed
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <h2 className="mt-8 text-[13.5px] font-semibold">In the ledger</h2>
        <p className="mt-1 text-[12.5px] text-faint">
          {new Set((ledger.data?.items ?? []).filter((e) => !e.retired && e.scope !== 'US').map((e) => e.scope)).size} of 51 states and DC have a reviewed entry.
        </p>
        <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
          {(ledger.data?.items ?? []).map((entry) => (
            <LedgerRow key={entry.id} entry={entry} onEdit={() => startEdit(entry)} onRetire={() => setConfirming(entry)} />
          ))}
          {ledger.data && ledger.data.items.length === 0 && (
            <li className="flex items-center gap-2 px-4 py-4 text-[13px] text-faint">
              <Check className="size-4" /> Nothing yet. The four national entries appear on the first public visit.
            </li>
          )}
        </ul>
        {ledger.error && <p className="mt-3 text-[13px] text-warning">{ledger.error instanceof Error ? ledger.error.message : 'Could not load the ledger.'}</p>}

        <ConfirmDialog
          open={Boolean(confirming)}
          onClose={() => setConfirming(null)}
          title="Remove this entry?"
          description={confirming ? `${confirming.name} leaves the public list at once. The record stays in the ledger so its history is kept.` : ''}
          confirmLabel="Remove"
          onConfirm={() => confirming && void retire(confirming)}
        />
      </div>
    </div>
  )
}

/** One ledger row, with the last five saved values behind a toggle. */
function LedgerRow({ entry, onEdit, onRetire }: { entry: LedgerEntry; onEdit: () => void; onRetire: () => void }) {
  const [open, setOpen] = useState(false)
  const history = useHistory(entry.id, open)
  const rows = history.data?.items ?? []
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium">{entry.name}</span>
          <span className="mt-0.5 block text-[12px] text-faint">
            {entry.scope} · checked by {entry.reviewer} · {entry.reviewed}
          </span>
        </span>
        {entry.retired && <Badge tone="neutral">Removed</Badge>}
        {!entry.retired && isDue(entry.reviewed) && <Badge tone="warning">Recheck</Badge>}
        {!entry.retired && <Badge tone="success">Live</Badge>}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="inline-flex h-8 items-center rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg"
        >
          History
        </button>
        {!entry.retired && (
          <button type="button" onClick={onEdit} className="inline-flex h-8 items-center rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg">
            Edit
          </button>
        )}
        {!entry.retired && (
          <button type="button" onClick={onRetire} className="inline-flex h-8 items-center gap-1 rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-warning" aria-label={`Remove ${entry.name}`}>
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2 rounded-tile bg-surface-2/60 px-3 py-2">
          {history.isLoading && <p className="text-[12.5px] text-faint">Loading history…</p>}
          {!history.isLoading && rows.length === 0 && <p className="text-[12.5px] text-faint">No earlier value. This entry has not been edited since it was added.</p>}
          {rows.length > 0 && (
            <ul className="space-y-1.5">
              {rows.map((row) => (
                <li key={row.id} className="text-[12.5px] leading-snug text-muted">
                  <span className="text-faint">{new Date(row.changed_at).toISOString().slice(0, 10)}</span> · {row.name} · checked by {row.reviewer} on {row.reviewed_on}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}
