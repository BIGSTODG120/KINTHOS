import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { DAILY_MESSAGE_LIMIT, OWNER_PROVIDERS } from '../../shared/config'
import { Avatar, Badge, Button, ConfirmDialog, Input, useToast } from '../components/ui'
import { ApiError, useDeleteAccount, useDeleteAllConversations, useDeleteKey, useExportData, useKeys, useMe, useSaveKey, useUpdateName } from '../lib/api'
import { untilLabel } from '../lib/format'

export function Settings() {
  const { data: me } = useMe()
  const toast = useToast()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const [confirmAccount, setConfirmAccount] = useState(false)
  const clear = useDeleteAllConversations()
  const exportData = useExportData()
  const deleteAccount = useDeleteAccount()
  const keys = useKeys()
  const saveKey = useSaveKey()
  const removeKey = useDeleteKey()
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  if (!me) return null
  const connections: { label: string; ok: boolean; detail: string; action?: React.ReactNode }[] = [
    {
      label: `${OWNER_PROVIDERS[me.capabilities.aiProvider].name} API`,
      ok: me.capabilities.ai,
      detail: me.capabilities.ai ? `The ${OWNER_PROVIDERS[me.capabilities.aiProvider].name} key is set` : 'No owner API key is set',
      action: me.capabilities.ai ? undefined : (
        <a href={OWNER_PROVIDERS[me.capabilities.aiProvider].keysUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-tile px-2.5 text-[13px] font-medium text-fg transition-colors hover:bg-surface-2">
          Get a key
          <ArrowUpRight className="size-3.5" />
        </a>
      ),
    },
    { label: 'Database', ok: me.capabilities.database, detail: 'D1 via the DB binding' },
    { label: 'Sign in with FreeBuff', ok: me.capabilities.auth === 'freebuff', detail: me.capabilities.auth === 'freebuff' ? 'FREEBUFF_CLIENT_ID is set' : 'Using the local development user' },
  ]
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[640px] px-5 py-8 md:px-6 md:py-10">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Settings</h1>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Account</h2>
          <div className="mt-3 flex items-center gap-4 rounded-card bg-surface p-4 shadow-card">
            <Avatar name={me.user.name ?? me.user.email ?? 'You'} src={me.user.picture} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{me.user.name ?? 'Signed in'}</p>
              {me.user.email && <p className="truncate text-[13px] text-muted">{me.user.email}</p>}
            </div>
            {me.capabilities.auth === 'freebuff' ? (
              <form method="post" action="/auth/freebuff/signout">
                <input type="hidden" name="returnTo" value="/" />
                <Button type="submit">Sign out</Button>
              </form>
            ) : (
              <Badge tone="warning">Development user</Badge>
            )}
          </div>
          <DisplayNameForm current={me.user.name ?? ''} signInName={me.user.signInName} />
        </section>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Usage</h2>
          <div className="mt-3 rounded-card bg-surface p-4 shadow-card">
            <div className="flex items-baseline justify-between">
              <p className="text-[15px] font-medium">
                {me.usage.used} of {DAILY_MESSAGE_LIMIT} replies today
              </p>
              <p className="text-[12.5px] text-faint">Resets {untilLabel(me.usage.resetsAt)}</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-[3px] bg-surface-2">
              <div className="h-full rounded-[3px] bg-fg transition-[width] duration-500" style={{ width: `${Math.min(100, Math.round((me.usage.used / DAILY_MESSAGE_LIMIT) * 100))}%` }} />
            </div>
          </div>
        </section>

        {me.capabilities.admin && (
          <section className="mt-8">
            <h2 className="text-[13.5px] font-semibold">Moderation</h2>
            <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
              {[
                { to: '/admin/reviews', title: 'Resource ledger', note: 'Add and re-date state entries. Every save stamps today’s date and your name.' },
                { to: '/admin/moderation', title: 'Flagged messages', note: 'Read a reported room message, hide it, or close the report.' },
                { to: '/admin/supporters', title: 'Peer supporter directory', note: 'Add a person only after they agree and the credential is checked.' },
                { to: '/admin/monitor', title: 'Status', note: 'Database, AI key, error count and row counts for this worker instance.' },
              ].map((item) => (
                <li key={item.to} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium">{item.title}</p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">{item.note}</p>
                  </div>
                  <Link to={item.to} className="inline-flex h-8 shrink-0 items-center rounded-tile bg-surface-2 px-3 text-[13px] font-medium text-fg hover:bg-raised">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Your API key</h2>
          <div className="mt-3 rounded-card bg-surface p-4 shadow-card">
            {!keys.data ? null : keys.data.key ? (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium">
                    {keys.data.providers.find((p) => p.id === keys.data!.key!.provider)?.name ?? keys.data.key.provider} key ending {keys.data.key.last4}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-faint">Encrypted on the server. The key cannot be shown again.</p>
                </div>
                <Button
                  variant="danger"
                  disabled={removeKey.isPending}
                  onClick={() =>
                    removeKey.mutate(undefined, {
                      onSuccess: () => toast('Key removed'),
                      onError: () => toast('Could not remove the key', 'danger'),
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  saveKey.mutate(
                    { provider, apiKey },
                    {
                      onSuccess: () => {
                        setApiKey('')
                        toast('Key saved and checked')
                      },
                      onError: (error) => toast(error instanceof ApiError ? error.message : 'Could not save the key', 'danger'),
                    },
                  )
                }}
              >
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Use your own OpenAI-compatible provider. The key is checked, then encrypted. Replies use your key before the app key.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={provider}
                    onChange={(event) => setProvider(event.target.value)}
                    className="h-10 rounded-tile bg-surface-2 px-3 text-[13.5px] text-fg outline-none ring-focus"
                    aria-label="Provider"
                  >
                    {keys.data.providers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value.trim())}
                    placeholder="Paste the API key"
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1"
                    aria-label="API key"
                  />
                  <Button type="submit" disabled={saveKey.isPending || apiKey.length < 16}>
                    {saveKey.isPending ? 'Checking' : 'Save'}
                  </Button>
                </div>
                {!keys.data.available && (
                  <p className="text-[12.5px] text-warning">The server needs KEY_ENCRYPTION_SECRET before it can store a key.</p>
                )}
                <p className="text-[12px] text-faint">
                  Get a key from{' '}
                  {keys.data.providers.map((item, index) => (
                    <span key={item.id}>
                      {index > 0 ? ', ' : ''}
                      <a className="underline underline-offset-2 hover:text-fg" href={item.keysUrl} target="_blank" rel="noreferrer">
                        {item.name}
                      </a>
                    </span>
                  ))}
                  .
                </p>
              </form>
            )}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Connections</h2>
          <ul className="mt-3 divide-y divide-line rounded-card bg-surface shadow-card">
            {connections.map((item) => (
              <li key={item.label} className="flex min-h-13 items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-medium">{item.label}</span>
                  <span className="block truncate text-[12px] text-faint">{item.detail}</span>
                </span>
                {item.action}
                <Badge tone={item.ok ? 'success' : 'neutral'}>{item.ok ? 'Connected' : 'Not set'}</Badge>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Data</h2>
          <div className="mt-3 flex items-center justify-between gap-4 rounded-card bg-surface p-4 shadow-card">
            <div>
              <p className="text-[13.5px] font-medium">Export your data</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">Downloads a JSON file of your chats, messages, rooms and usage. It holds no API keys.</p>
            </div>
            <Button
              disabled={exportData.isPending}
              onClick={() =>
                exportData.mutate(undefined, {
                  onSuccess: () => toast('Export downloaded'),
                  onError: (error) => toast(error instanceof ApiError ? error.message : 'Could not export your data', 'danger'),
                })
              }
            >
              {exportData.isPending ? 'Preparing' : 'Export'}
            </Button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-4 rounded-card bg-surface p-4 shadow-card">
            <div>
              <p className="text-[13.5px] font-medium">Delete all chats</p>
              <p className="text-[12.5px] text-faint">Removes every conversation and message.</p>
            </div>
            <Button variant="danger" onClick={() => setConfirm(true)}>
              Delete
            </Button>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-[13.5px] font-semibold">Delete account</h2>
          <div className="mt-3 flex items-center justify-between gap-4 rounded-card bg-surface p-4 shadow-card">
            <div>
              <p className="text-[13.5px] font-medium">Delete your account data</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-faint">
                Removes your chats, messages, saved key and room posts. Empty rooms you opened are deleted. Rooms other people wrote in are closed. Reports stay as the record.
              </p>
            </div>
            <Button variant="danger" onClick={() => setConfirmAccount(true)}>
              Delete
            </Button>
          </div>
        </section>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete all chats?"
        description="Every conversation is removed for good."
        confirmLabel="Delete everything"
        loading={clear.isPending}
        onConfirm={() =>
          clear.mutate(undefined, {
            onSuccess: () => {
              setConfirm(false)
              toast('All chats deleted')
              navigate('/app')
            },
            onError: () => toast('Could not delete your chats', 'danger'),
          })
        }
      />
      <ConfirmDialog
        open={confirmAccount}
        onClose={() => setConfirmAccount(false)}
        title="Delete your account data?"
        description="Your chats, messages, saved API key and room posts are removed. Empty rooms you opened are deleted. Rooms other people wrote in are closed. Resource and moderator reports stay as the record. Signing in again starts you empty."
        confirmLabel="Delete my data"
        loading={deleteAccount.isPending}
        onConfirm={() =>
          deleteAccount.mutate(undefined, {
            onSuccess: () => {
              setConfirmAccount(false)
              toast('Account data deleted')
              navigate('/')
            },
            onError: () => toast('Could not delete the account data', 'danger'),
          })
        }
      />
    </div>
  )
}

/** The name shown in group rooms. It does not touch the sign-in account. */
function DisplayNameForm({ current, signInName }: { current: string; signInName?: string }) {
  const [name, setName] = useState(current)
  const update = useUpdateName()
  const toast = useToast()
  useEffect(() => setName(current), [current])
  const trimmed = name.trim().replace(/\s+/g, ' ')
  const canSave = trimmed.length >= 2 && trimmed.length <= 40 && trimmed !== current
  const custom = Boolean(signInName && current !== signInName)
  const onError = (error: unknown) => toast(error instanceof ApiError ? error.message : 'Could not save the display name', 'danger')
  return (
    <form
      className="mt-3 rounded-card bg-surface p-4 shadow-card"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canSave) return
        update.mutate(trimmed, { onSuccess: () => toast('Display name saved'), onError })
      }}
    >
      <span className="mb-1 block text-[12.5px] font-medium text-muted">Display name</span>
      <div className="flex flex-wrap gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoComplete="off"
          aria-label="Display name"
          className="min-w-[180px] flex-1"
        />
        <Button type="submit" disabled={!canSave || update.isPending}>
          {update.isPending ? 'Saving' : 'Save name'}
        </Button>
        {custom && (
          <Button
            type="button"
            onClick={() => update.mutate('', { onSuccess: () => toast('Using your sign-in name'), onError })}
            disabled={update.isPending}
          >
            Use sign-in name
          </Button>
        )}
      </div>
      <p className="mt-2 text-[12px] text-faint">
        Shown in group rooms and on rooms you open. Your sign-in account does not change. Use 2 to 40 characters with a letter or number. Do not use staff words such as admin or moderator.
      </p>
    </form>
  )
}
