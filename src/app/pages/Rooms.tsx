import { ArrowLeft, MessageCircle, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { Room } from '../../shared/types'
import { Badge, Button, Dialog, Input, Spinner, useToast } from '../components/ui'
import { useCreateRoom, useRooms } from '../lib/api'

const EMPTY = { name: '', topic: '' }

/** Last activity, in plain words. No invented response time. */
function when(at: number | null): string {
  if (!at) return 'No messages yet'
  const minutes = Math.floor((Date.now() - at) / 60_000)
  if (minutes < 1) return 'Active now'
  if (minutes === 1) return '1 minute ago'
  if (minutes < 60) return `${minutes} minutes ago`
  const hours = Math.floor(minutes / 60)
  if (hours === 1) return '1 hour ago'
  if (hours < 24) return `${hours} hours ago`
  return new Date(at).toISOString().slice(0, 10)
}

/**
 * Signed in. A group room is one shared conversation. The list polls, so a new
 * room or message appears without a reload. Nothing here is a live staffed
 * line, and the page says so.
 */
export function Rooms() {
  const rooms = useRooms()
  const create = useCreateRoom()
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const { room } = await create.mutateAsync({ name: form.name.trim(), topic: form.topic.trim() })
      setForm(EMPTY)
      setOpen(false)
      navigate(`/rooms/${room.id}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not open the room', 'danger')
    }
  }

  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-5 py-8 md:px-6 md:py-10">
        <Link to="/app" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Chats
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Group rooms</h1>
            <p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-muted">
              A room is one shared conversation for members. Your account name shows with each message. A moderator can close a room and take a message down. No one watches these rooms around the clock.
            </p>
          </div>
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus /> Open a room
          </Button>
        </div>

        {rooms.isLoading && (
          <div className="grid place-items-center py-14">
            <Spinner />
          </div>
        )}

        {rooms.error && (
          <p className="mt-6 rounded-card bg-surface px-4 py-3 text-[13px] text-warning shadow-card">
            {rooms.error instanceof Error ? rooms.error.message : 'Could not load the rooms.'}
          </p>
        )}

        {rooms.data && (
          <ul className="mt-6 divide-y divide-line rounded-card bg-surface shadow-card">
            {rooms.data.items.map((room) => (
              <RoomRow key={room.id} room={room} />
            ))}
            {rooms.data.items.length === 0 && (
              <li className="flex flex-col items-center gap-2 px-5 py-10 text-center">
                <Users className="size-5 text-faint" />
                <p className="text-[14px] font-medium">No rooms are open yet.</p>
                <p className="max-w-[46ch] text-[13px] leading-relaxed text-faint">Open one and say what you want to talk about. A room stays open until the person who opened it closes it.</p>
              </li>
            )}
          </ul>
        )}

        <p className="mt-6 text-[12.5px] leading-relaxed text-faint">
          If someone may be in danger, do not wait for a reply here. Call 988, or call 911.
        </p>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Open a room"
        description="Give it a clear name and say what the room is for. You can close it at any time."
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="room-form" loading={create.isPending} disabled={form.name.trim().length < 3 || form.topic.trim().length < 10}>
              Open room
            </Button>
          </>
        }
      >
        <form id="room-form" onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">Name</span>
            <Input value={form.name} onChange={(e) => setForm((old) => ({ ...old, name: e.target.value }))} maxLength={60} placeholder="Evening check-in" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-muted">What is this room for?</span>
            <textarea
              value={form.topic}
              onChange={(e) => setForm((old) => ({ ...old, topic: e.target.value }))}
              rows={3}
              maxLength={300}
              placeholder="A calm place to say how the day went and hear someone else."
              className="w-full rounded-control border border-line-strong bg-surface-2 p-3 text-[13.5px] text-fg placeholder:text-faint focus:border-accent/60 focus:outline-none"
            />
          </label>
          <p className="text-[12px] leading-relaxed text-faint">Everyone in the app can read this room. Do not share names or details you would not say out loud.</p>
        </form>
      </Dialog>
    </div>
  )
}

function RoomRow({ room }: { room: Room }) {
  return (
    <li>
      <Link to={`/rooms/${room.id}`} className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-surface-2/60">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-tile bg-surface-2 text-muted">
          <MessageCircle className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[14.5px] font-medium">{room.name}</span>
            <Badge tone="neutral">{room.messageCount === 1 ? '1 message' : `${room.messageCount} messages`}</Badge>
          </span>
          <span className="mt-1 block line-clamp-2 text-[13px] text-muted">{room.topic}</span>
          <span className="mt-1 block text-[12px] text-faint">
            Opened by {room.createdBy} · {when(room.lastAt)}
          </span>
        </span>
      </Link>
    </li>
  )
}
