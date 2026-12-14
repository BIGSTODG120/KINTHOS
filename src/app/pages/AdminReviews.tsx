import { ArrowLeft, Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { STATES } from '../../shared/states'
import type { LedgerEntry } from '../../shared/types'
import { Badge, Button, Input, useToast } from '../components/ui'
import { api, useLedger } from '../lib/api'

const empty = { scope: 'US', name: '', what: '', url: '', phone: '', text: '', hours: '', reviewer: '' }

// Signed in and admin only. Every save stamps today's date and the reviewer's
// name, so the public list always shows who checked an entry and when.
export function AdminReviews() {
  const toast = useToast()
  const ledger = useLedger()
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

        <h2 className="mt-8 text-[13.5px] font-semibold">In the ledger</h2>
        <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
          {(ledger.data?.items ?? []).map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{entry.name}</span>
                <span className="mt-0.5 block text-[12px] text-faint">
                  {entry.scope} · checked by {entry.reviewer} · {entry.reviewed}
                </span>
              </span>
              {entry.retired && <Badge tone="neutral">Removed</Badge>}
              {!entry.retired && <Badge tone="success">Live</Badge>}
              <button type="button" onClick={() => startEdit(entry)} className="inline-flex h-8 items-center rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg">
                Edit
              </button>
              {!entry.retired && (
                <button type="button" onClick={() => retire(entry)} className="inline-flex h-8 items-center gap-1 rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-warning" aria-label={`Remove ${entry.name}`}>
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </li>
          ))}
          {ledger.data && ledger.data.items.length === 0 && (
            <li className="flex items-center gap-2 px-4 py-4 text-[13px] text-faint">
              <Check className="size-4" /> Nothing yet. The four national entries appear on the first public visit.
            </li>
          )}
        </ul>
        {ledger.error && <p className="mt-3 text-[13px] text-warning">{ledger.error instanceof Error ? ledger.error.message : 'Could not load the ledger.'}</p>}
      </div>
    </div>
  )
}
