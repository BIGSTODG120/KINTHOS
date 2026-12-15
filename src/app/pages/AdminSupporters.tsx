import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { STATES } from '../../shared/states'
import type { Supporter } from '../../shared/types'
import { Badge, Button, ConfirmDialog, Dialog, Input, useToast } from '../components/ui'
import { useAdminSupporters, useRetireSupporter, useSaveSupporter } from '../lib/api'

const empty = {
  name: '',
  role: '',
  credential: '',
  credentialBody: '',
  region: 'US',
  bio: '',
  contactKind: 'email' as 'email' | 'phone',
  contact: '',
  available: '',
  reviewer: '',
}

type Form = typeof empty

// Signed in and admin only. Add a person only after they agree and after the
// credential and the contact details are checked. Every save stamps today.
export function AdminSupporters() {
  const toast = useToast()
  const listed = useAdminSupporters()
  const save = useSaveSupporter()
  const retire = useRetireSupporter()
  const [form, setForm] = useState<Form>(empty)
  const [editing, setEditing] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [consent, setConsent] = useState(false)
  const [confirming, setConfirming] = useState<Supporter | null>(null)

  const set = (key: keyof Form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((old) => ({ ...old, [key]: event.target.value }))

  const startAdd = () => {
    setForm(empty)
    setEditing(null)
    setConsent(false)
    setOpen(true)
  }

  const startEdit = (person: Supporter) => {
    setForm({
      name: person.name,
      role: person.role,
      credential: person.credential,
      credentialBody: person.credentialBody,
      region: person.region,
      bio: person.bio,
      contactKind: person.contactKind,
      contact: person.contact,
      available: person.available,
      reviewer: person.reviewer,
    })
    setEditing(person.id)
    // The person is already listed, so consent was given before.
    setConsent(true)
    setOpen(true)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      await save.mutateAsync(editing ? { ...form, id: editing } : form)
      toast(editing ? 'Entry updated with today’s date' : 'Person added to the directory')
      setOpen(false)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save this person', 'danger')
    }
  }

  const remove = async (person: Supporter) => {
    try {
      await retire.mutateAsync(person.id)
      toast('Removed from the public directory')
      setConfirming(null)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not remove this person', 'danger')
    }
  }

  const items = listed.data?.items ?? []

  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-5 py-8 md:px-6 md:py-10">
        <Link to="/settings" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Settings
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Peer supporter directory</h1>
            <p className="mt-2 max-w-[60ch] text-[13.5px] leading-relaxed text-muted">
              Add a person only after they agree to be listed and you have checked the credential and the contact details. Today’s date goes on the entry.
            </p>
          </div>
          <Button variant="primary" onClick={startAdd}>
            <Plus /> Add person
          </Button>
        </div>

        {listed.isLoading && <p className="mt-8 text-[13px] text-faint">Loading the directory…</p>}
        {listed.error && (
          <p className="mt-6 rounded-card bg-surface p-4 text-[13px] text-warning shadow-card">
            {listed.error instanceof Error ? listed.error.message : 'Could not load the directory.'}
          </p>
        )}

        <ul className="mt-6 divide-y divide-line rounded-card bg-surface shadow-card">
          {items.map((person) => (
            <li key={person.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium">{person.name}</span>
                  <span className="mt-0.5 block text-[12px] text-faint">
                    {person.role} · {person.region} · {person.contactKind === 'email' ? 'email' : 'phone'} · checked by {person.reviewer} on {person.reviewedOn}
                  </span>
                </span>
                {person.retired ? <Badge tone="neutral">Removed</Badge> : <Badge tone="success">Listed</Badge>}
                <button
                  type="button"
                  onClick={() => startEdit(person)}
                  className="inline-flex h-8 items-center gap-1 rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg"
                >
                  <Pencil className="size-3.5" /> Edit
                </button>
                {!person.retired && (
                  <button
                    type="button"
                    onClick={() => setConfirming(person)}
                    className="inline-flex h-8 items-center gap-1 rounded-tile px-2 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-warning"
                    aria-label={`Remove ${person.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
          {listed.data && items.length === 0 && (
            <li className="px-4 py-6 text-[13px] leading-relaxed text-faint">
              No one is listed yet. Add a person only after they agree and you have seen the credential.
            </li>
          )}
        </ul>

        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title={editing ? 'Edit this person' : 'Add a peer supporter'}
          description="This entry appears in public with the credential and today’s date."
          width={560}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="primary" type="submit" form="supporter-form" loading={save.isPending} disabled={!consent}>
                {editing ? 'Save and re-date' : 'Add person'}
              </Button>
            </>
          }
        >
          <form id="supporter-form" onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Name</span>
                <Input value={form.name} onChange={set('name')} maxLength={80} placeholder="The name they use" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Role</span>
                <Input value={form.role} onChange={set('role')} maxLength={80} placeholder="Peer support worker" />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Credential</span>
                <Input value={form.credential} onChange={set('credential')} maxLength={120} placeholder="Certified Peer Support Specialist" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Issued by</span>
                <Input value={form.credentialBody} onChange={set('credentialBody')} maxLength={120} placeholder="State program, or Self" />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">State or national</span>
              <select value={form.region} onChange={set('region')} className="h-9 w-full rounded-control border border-line-strong bg-surface px-3 text-[13.5px] text-fg outline-none">
                <option value="US">National (US)</option>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-muted">How they help</span>
              <textarea
                value={form.bio}
                onChange={set('bio')}
                rows={3}
                maxLength={600}
                placeholder="What they offer, in their words."
                className="w-full rounded-control border border-line-strong bg-surface p-3 text-[13.5px] text-fg placeholder:text-faint focus:border-accent/60 focus:outline-none"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Contact by</span>
                <select value={form.contactKind} onChange={set('contactKind')} className="h-9 w-full rounded-control border border-line-strong bg-surface px-3 text-[13.5px] text-fg outline-none">
                  <option value="email">Email</option>
                  <option value="phone">Phone</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">{form.contactKind === 'email' ? 'Email address' : 'Phone number'}</span>
                <Input
                  value={form.contact}
                  onChange={set('contact')}
                  inputMode={form.contactKind === 'email' ? 'email' : 'tel'}
                  placeholder={form.contactKind === 'email' ? 'name@example.org' : '(919) 555-0100'}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">When they are reachable</span>
                <Input value={form.available} onChange={set('available')} maxLength={100} placeholder="Weekdays, 6 pm to 9 pm ET" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-muted">Checked by</span>
                <Input value={form.reviewer} onChange={set('reviewer')} maxLength={80} placeholder="Your name" />
              </label>
            </div>
            <label className="flex items-start gap-2.5 rounded-tile bg-surface-2/60 p-3">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-accent" />
              <span className="text-[12.5px] leading-relaxed text-muted">
                This person agreed to be listed, with this contact method, and knows they can ask to be removed.
              </span>
            </label>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(confirming)}
          onClose={() => setConfirming(null)}
          title="Remove this person?"
          description={confirming ? `${confirming.name} leaves the public directory at once. The record stays in the admin list.` : ''}
          confirmLabel="Remove"
          loading={retire.isPending}
          onConfirm={() => confirming && void remove(confirming)}
        />
      </div>
    </div>
  )
}
