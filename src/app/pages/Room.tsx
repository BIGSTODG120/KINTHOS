import { ArrowLeft, Copy, Flag, Lock, Send, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { MESSAGE_REPORT_REASONS } from '../../shared/config'
import type { RoomMessage } from '../../shared/types'
import { Badge, Button, ConfirmDialog, Dialog, Spinner, useToast } from '../components/ui'
import { useCloseRoom, useDeleteRoomMessage, useMe, usePostRoomMessage, useReportMessage, useRoom, useRoomByCode, useRoomInvite } from '../lib/api'

/** A short, local time. The exact date is not useful inside one room. */
function at(time: number): string {
  return new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function Room() {
  const { id } = useParams()
  const page = useRoom(id)
  const me = useMe()
  const closeRoom = useCloseRoom()
  const remove = useDeleteRoomMessage(id)
  const post = usePostRoomMessage(id)
  const report = useReportMessage()
  const invite = useRoomInvite()
  const toast = useToast()

  const [inviteLink, setInviteLink] = useState<{ code: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const [draft, setDraft] = useState('')
  const [closing, setClosing] = useState(false)
  const [removing, setRemoving] = useState<RoomMessage | null>(null)
  const [reporting, setReporting] = useState<RoomMessage | null>(null)
  const [reason, setReason] = useState<string>(MESSAGE_REPORT_REASONS[0].id)
  const [details, setDetails] = useState('')

  const room = page.data?.room
  const messages = page.data?.messages ?? []
  const admin = me.data?.capabilities.admin ?? false
  const closed = room?.closed ?? false
  // The server marks the room when this member opened it. A display name is not
  // unique, so the page cannot work this out from the name.
  const creator = room?.own ?? false

  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, id])

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault()
    const body = draft.trim()
    if (!body || closed) return
    try {
      await post.mutateAsync(body)
      setDraft('')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not send the message', 'danger')
    }
  }

  const openInvite = async () => {
    if (!room) return
    try {
      const link = await invite.mutateAsync(room.id)
      setInviteLink(link)
      setCopied(false)
      try {
        await navigator.clipboard.writeText(link.url)
        setCopied(true)
      } catch {
        // No clipboard access: the dialog shows the link so it can be copied
        // by hand.
        setCopied(false)
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not make an invite link', 'danger')
    }
  }

  const copyInvite = async () => {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink.url)
      setCopied(true)
    } catch {
      setCopied(false)
      toast('Select the link and copy it by hand.')
    }
  }

  const sendReport = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!reporting || !id) return
    try {
      await report.mutateAsync({ roomId: id, messageId: reporting.id, reason, details: details.trim() })
      toast('Thank you. A moderator will read this.')
      setReporting(null)
      setReason(MESSAGE_REPORT_REASONS[0].id)
      setDetails('')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not send the report', 'danger')
    }
  }

  if (page.isLoading) {
    return (
      <div className="grid flex-1 place-items-center">
        <Spinner />
      </div>
    )
  }

  if (page.error || !room) {
    return (
      <div className="grid flex-1 place-items-center p-6 text-center">
        <div>
          <p className="text-[15px] font-medium">This room is not here.</p>
          <Link to="/rooms" className="mt-2 inline-block text-[13.5px] text-muted underline underline-offset-2 hover:text-fg">
            Back to the rooms
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-line px-4 py-3 md:px-5">
        <div className="mx-auto flex max-w-[760px] flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <Link to="/rooms" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-fg">
              <ArrowLeft className="size-3.5" /> Group rooms
            </Link>
            <h1 className="mt-1.5 flex flex-wrap items-center gap-2 text-[18px] font-semibold tracking-[-0.01em]">
              {room.name}
              {closed && (
                <Badge tone="neutral">
                  <Lock className="size-3" /> Closed
                </Badge>
              )}
            </h1>
            <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted">{room.topic}</p>
            <p className="mt-1 text-[12px] text-faint">Opened by {room.createdBy}</p>
          </div>
          {!closed && (admin || creator) && (
            <div className="flex gap-2">
              <Button size="sm" onClick={openInvite} loading={invite.isPending}>
                {!invite.isPending && <UserPlus className="size-3.5" />}
                Invite
              </Button>
              <Button size="sm" onClick={() => setClosing(true)}>
                Close room
              </Button>
            </div>
          )}
        </div>
      </header>

      <div ref={scroller} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[760px] px-4 py-4 md:px-6">
          {messages.length === 0 ? (
            <p className="py-10 text-center text-[13.5px] text-faint">No messages yet. Say something short and true.</p>
          ) : (
            <ul className="space-y-4">
              {messages.map((message) => (
                <MessageRow
                  key={message.id}
                  message={message}
                  canRemove={message.own || admin}
                  canReport={!message.own}
                  onRemove={() => setRemoving(message)}
                  onReport={() => setReporting(message)}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[760px] px-4 pb-4 md:px-6 md:pb-6">
        {closed ? (
          <p className="rounded-control bg-surface-2 px-4 py-3 text-center text-[13px] text-muted">
            This room is closed. No one can post here. The messages stay readable.
          </p>
        ) : (
          <form onSubmit={send} className="flex items-end gap-2 rounded-card border border-line-strong bg-surface p-2 shadow-card focus-within:border-fg/30">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send()
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Write a message"
              aria-label="Message"
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[13.5px] text-fg placeholder:text-faint focus:outline-none"
            />
            <Button type="submit" variant="primary" size="icon" aria-label="Send" loading={post.isPending} disabled={!draft.trim()}>
              {!post.isPending && <Send />}
            </Button>
          </form>
        )}
        <p className="mt-2 text-center text-[11.5px] text-faint">Everyone signed in can read this room. Do not post names or private details.</p>
      </div>

      <ConfirmDialog
        open={closing}
        onClose={() => setClosing(false)}
        title="Close this room?"
        description="No one can post after this. The messages stay readable, and the room leaves the list."
        confirmLabel="Close room"
        loading={closeRoom.isPending}
        onConfirm={() =>
          closeRoom.mutate(room.id, {
            onSuccess: () => {
              setClosing(false)
              toast('Room closed')
            },
            onError: (error) => toast(error instanceof Error ? error.message : 'Could not close the room', 'danger'),
          })
        }
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title="Remove this message?"
        description="It disappears for everyone in the room. A moderator keeps a record of reports."
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null)
              toast('Message removed')
            },
            onError: (error) => toast(error instanceof Error ? error.message : 'Could not remove the message', 'danger'),
          })
        }}
      />

      <Dialog
        open={Boolean(inviteLink)}
        onClose={() => setInviteLink(null)}
        title="Invite someone"
        description="Anyone signed in who opens this link can read this room and post in it."
        footer={<Button onClick={() => setInviteLink(null)}>Done</Button>}
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">Invite link</span>
            <input
              readOnly
              value={inviteLink?.url ?? ''}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Invite link"
              className="h-10 w-full rounded-control border border-line-strong bg-surface-2 px-3 text-[13px] text-fg focus:border-accent/60 focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={copyInvite}>
              <Copy className="size-3.5" />
              {copied ? 'Copy again' : 'Copy link'}
            </Button>
            <span className="text-[12px] text-faint">{copied ? 'The link is on your clipboard.' : 'Select the link and copy it by hand.'}</span>
          </div>
          <p className="text-[12px] leading-relaxed text-faint">
            This link stays the same while the room is open. Closing the room stops it. Do not post it in public places.
          </p>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(reporting)}
        onClose={() => setReporting(null)}
        title="Report this message"
        description="This goes to a moderator. It does not remove the message."
        footer={
          <>
            <Button onClick={() => setReporting(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="message-report" loading={report.isPending} disabled={reason === 'other' && details.trim().length < 5}>
              Send report
            </Button>
          </>
        }
      >
        <form id="message-report" onSubmit={sendReport} className="space-y-3">
          {reporting && <blockquote className="rounded-tile bg-surface-2 px-3 py-2 text-[13px] leading-relaxed text-muted">{reporting.body}</blockquote>}
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">What is wrong?</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-[13.5px] text-fg focus:border-accent/60 focus:outline-none">
              {MESSAGE_REPORT_REASONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">Details {reason === 'other' ? '' : '(optional)'}</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="What did you see?"
              className="w-full rounded-control border border-line-strong bg-surface-2 p-3 text-[13.5px] text-fg placeholder:text-faint focus:border-accent/60 focus:outline-none"
            />
          </label>
          <p className="text-[12px] leading-relaxed text-faint">If someone may be in danger, call 988 now. A report does not alert anyone.</p>
        </form>
      </Dialog>
    </div>
  )
}

// Opens an invite link. The code is looked up first, then the page moves to
// the room. A bad or closed code shows one short message.
export function RoomJoin() {
  const { code } = useParams()
  const lookup = useRoomByCode(code)
  const navigate = useNavigate()

  useEffect(() => {
    if (lookup.data?.room.id) navigate(`/rooms/${lookup.data.room.id}`, { replace: true })
  }, [lookup.data, navigate])

  if (lookup.isError) {
    return (
      <div className="grid flex-1 place-items-center p-6 text-center">
        <div>
          <p className="text-[15px] font-medium">This invite link is not valid.</p>
          <p className="mt-1 text-[13.5px] text-muted">The room may be closed, or the link is incomplete.</p>
          <Link to="/rooms" className="mt-3 inline-block text-[13.5px] text-muted underline underline-offset-2 hover:text-fg">
            See the open rooms
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="grid flex-1 place-items-center">
      <Spinner />
    </div>
  )
}

function MessageRow({
  message,
  canRemove,
  canReport,
  onRemove,
  onReport,
}: {
  message: RoomMessage
  canRemove: boolean
  canReport: boolean
  onRemove: () => void
  onReport: () => void
}) {
  return (
    <li className="group">
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-medium">{message.own ? 'You' : message.author}</span>
        <span className="text-[11.5px] text-faint">{at(message.createdAt)}</span>
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-fg">{message.body}</p>
      {(canRemove || canReport) && (
        <div className="mt-1 flex gap-1">
          {canReport && (
            <button type="button" onClick={onReport} className="inline-flex h-7 items-center gap-1 rounded-tile px-1.5 text-[12px] font-medium text-faint hover:bg-surface-2 hover:text-fg">
              <Flag className="size-3" /> Report
            </button>
          )}
          {canRemove && (
            <button type="button" onClick={onRemove} className="inline-flex h-7 items-center gap-1 rounded-tile px-1.5 text-[12px] font-medium text-faint hover:bg-surface-2 hover:text-warning">
              <Trash2 className="size-3" /> Remove
            </button>
          )}
        </div>
      )}
    </li>
  )
}
