// Group rooms: a shared space for signed-in members. A room has a name, a
// topic and a closed flag. Closing a room keeps its messages readable, because
// a conversation that helped someone should not vanish.
//
// The display name is the one the member chose in Settings, or the name on
// their sign-in account when none is set. No email and no member id ever
// leaves this file.

import { Hono } from 'hono'

import type { Room, RoomMessage } from '../shared/types'
import { privateJson } from './auth'
import { id, now, utcDay } from './db'
import type { AppContext } from './env'
import { isAdmin } from './reviews'

type Row = Record<string, unknown>

const MAX_OPEN_ROOMS = 40
const MAX_ROOMS_PER_DAY = 3
const MAX_MESSAGES_PER_MINUTE = 10

/**
 * The name shown with a room or a message: the member's chosen display name
 * first, then the name on the sign-in account, then a plain fallback.
 */
async function displayName(db: D1Database, user: { sub: string; name?: string }): Promise<string> {
  const row = await db.prepare(`SELECT display_name FROM users WHERE owner_sub = ?`).bind(user.sub).first<{ display_name: string | null }>()
  const chosen = typeof row?.display_name === 'string' ? row.display_name.trim() : ''
  if (chosen) return chosen
  return user.name?.trim() || 'Member'
}

const COUNTS = `(SELECT COUNT(*) FROM room_messages m WHERE m.room_id = r.id AND m.hidden = 0) AS message_count,
  (SELECT MAX(m.created_at) FROM room_messages m WHERE m.room_id = r.id AND m.hidden = 0) AS last_at`

const toRoom = (r: Row, viewer: string): Room => ({
  id: String(r.id),
  name: String(r.name),
  topic: String(r.topic),
  createdBy: String(r.created_name),
  own: String(r.created_by) === viewer,
  createdAt: Number(r.created_at),
  closed: Boolean(r.closed),
  messageCount: Number(r.message_count ?? 0),
  lastAt: r.last_at === null || r.last_at === undefined ? null : Number(r.last_at),
})

const toMessage = (r: Row, viewer: string): RoomMessage => ({
  id: String(r.id),
  roomId: String(r.room_id),
  author: String(r.author_name),
  body: String(r.body),
  createdAt: Number(r.created_at),
  own: String(r.author_sub) === viewer,
})

const text = (body: Record<string, unknown>, key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')

const roomById = (db: D1Database, roomId: string) =>
  db.prepare(`SELECT r.*, ${COUNTS} FROM rooms r WHERE r.id = ?`).bind(roomId).first<Row>()

// A short code that is safe in a URL. It is not a password: anyone signed in
// who holds the link can open the room, and the room page says so.
const inviteCode = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12)

const codeFor = async (db: D1Database, roomId: string) => {
  const row = await db.prepare(`SELECT code FROM room_invites WHERE room_id = ?`).bind(roomId).first<{ code: string }>()
  return row?.code ?? null
}

export const rooms = new Hono<AppContext>()

rooms.get('/', async (c) => {
  const rows = await c
    .get('db')
    .prepare(`SELECT r.*, ${COUNTS} FROM rooms r WHERE r.closed = 0 ORDER BY COALESCE(last_at, r.created_at) DESC LIMIT 100`)
    .all()
  const viewer = c.get('user').sub
  return privateJson(c, { items: rows.results.map((row) => toRoom(row as Row, viewer)) })
})

rooms.post('/', async (c) => {
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  const name = text(body, 'name')
  const topic = text(body, 'topic')
  if (name.length < 3 || name.length > 60) return c.json({ error: 'name', message: 'Give the room a name of 3 to 60 characters.' }, 400)
  if (topic.length < 10 || topic.length > 300) return c.json({ error: 'topic', message: 'Say what the room is for in 10 to 300 characters.' }, 400)

  const db = c.get('db')
  const open = await db.prepare(`SELECT COUNT(*) AS n FROM rooms WHERE closed = 0`).first<{ n: number }>()
  if (Number(open?.n ?? 0) >= MAX_OPEN_ROOMS) {
    return c.json({ error: 'too_many_rooms', message: `There are already ${MAX_OPEN_ROOMS} open rooms. Join one of those.` }, 429)
  }

  const user = c.get('user')
  const day = utcDay().start
  const made = await db.prepare(`SELECT COUNT(*) AS n FROM rooms WHERE created_by = ? AND created_at >= ?`).bind(user.sub, day).first<{ n: number }>()
  if (Number(made?.n ?? 0) >= MAX_ROOMS_PER_DAY) {
    return c.json({ error: 'limit', message: `You can open ${MAX_ROOMS_PER_DAY} rooms a day.` }, 429)
  }

  const roomId = id()
  await db
    .prepare(`INSERT INTO rooms (id, name, topic, created_by, created_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(roomId, name, topic, user.sub, await displayName(db, user), now())
    .run()
  const row = await roomById(db, roomId)
  return privateJson(c, { room: toRoom(row ?? {}, user.sub) })
})

// A member opens an invite link. The lookup never returns a room id for a
// wrong code, and a closed room is not reachable this way.
rooms.get('/by-code/:code', async (c) => {
  const code = c.req.param('code').trim()
  if (!/^[A-Za-z0-9]{8,32}$/.test(code)) {
    return c.json({ error: 'not_found', message: 'That invite link is not valid.' }, 404)
  }
  const row = await c
    .get('db')
    .prepare(`SELECT r.*, ${COUNTS} FROM rooms r JOIN room_invites i ON i.room_id = r.id WHERE i.code = ? AND r.closed = 0`)
    .bind(code)
    .first<Row>()
  if (!row) return c.json({ error: 'not_found', message: 'That invite link is not valid, or the room is closed.' }, 404)
  return privateJson(c, { room: toRoom(row, c.get('user').sub) })
})

// The creator or a moderator asks for the room's invite link. The code is made
// once and kept, so a link that was shared keeps working.
rooms.post('/:id/invite', async (c) => {
  const db = c.get('db')
  const roomId = c.req.param('id')
  // Read the body before any early answer, for the dev server reason above.
  await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const room = await roomById(db, roomId)
  if (!room) return c.json({ error: 'not_found', message: 'That room is not here.' }, 404)

  const user = c.get('user')
  if (String(room.created_by) !== user.sub && !isAdmin(c.env, user, c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'Only the person who opened this room or a moderator can invite people.' }, 403)
  }
  if (room.closed) return c.json({ error: 'closed', message: 'This room is closed. Open a new room to invite people.' }, 403)

  let code = await codeFor(db, roomId)
  for (let attempt = 0; attempt < 3 && !code; attempt++) {
    // A code that another room already holds is ignored, then tried again.
    await db.prepare(`INSERT OR IGNORE INTO room_invites (room_id, code, created_at) VALUES (?, ?, ?)`).bind(roomId, inviteCode(), now()).run()
    code = await codeFor(db, roomId)
  }
  if (!code) return c.json({ error: 'invite_failed', message: 'Could not make an invite link. Try again.' }, 500)

  return privateJson(c, { code, url: `${new URL(c.req.url).origin}/rooms/join/${code}` })
})

rooms.get('/:id', async (c) => {
  const db = c.get('db')
  const room = await roomById(db, c.req.param('id'))
  if (!room) return c.json({ error: 'not_found', message: 'That room is not here.' }, 404)
  const rows = await db
    // rowid breaks a tie when two messages share a millisecond, so the order
    // never flips between two reads.
    .prepare(
      `SELECT * FROM (SELECT rowid AS seq, * FROM room_messages WHERE room_id = ? AND hidden = 0 ORDER BY created_at DESC, rowid DESC LIMIT 100) ORDER BY created_at ASC, seq ASC`,
    )
    .bind(c.req.param('id'))
    .all()
  const viewer = c.get('user').sub
  return privateJson(c, { room: toRoom(room, viewer), messages: rows.results.map((row) => toMessage(row as Row, viewer)) })
})

rooms.post('/:id/messages', async (c) => {
  const db = c.get('db')
  const roomId = c.req.param('id')
  // Read the body before any early answer. The Cloudflare dev server fails a
  // POST whose body is left unread.
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  const room = await roomById(db, roomId)
  if (!room) return c.json({ error: 'not_found', message: 'That room is not here.' }, 404)
  if (room.closed) return c.json({ error: 'closed', message: 'This room is closed. The messages stay readable.' }, 403)

  const content = text(body, 'body')
  if (!content || content.length > 2000) return c.json({ error: 'body', message: 'Write a message of 1 to 2000 characters.' }, 400)

  const user = c.get('user')
  const recent = await db
    .prepare(`SELECT COUNT(*) AS n FROM room_messages WHERE author_sub = ? AND created_at > ?`)
    .bind(user.sub, now() - 60_000)
    .first<{ n: number }>()
  if (Number(recent?.n ?? 0) >= MAX_MESSAGES_PER_MINUTE) {
    return c.json({ error: 'slow_down', message: 'That is a lot at once. Wait a minute and send again.' }, 429)
  }

  const row = { id: id(), room_id: roomId, author_sub: user.sub, author_name: await displayName(db, user), body: content, created_at: now(), hidden: 0 }
  await db
    .prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(row.id, row.room_id, row.author_sub, row.author_name, row.body, row.created_at)
    .run()
  return privateJson(c, { message: toMessage(row, user.sub) }, 201)
})

rooms.patch('/:id', async (c) => {
  const db = c.get('db')
  const roomId = c.req.param('id')
  // Read the body before the early answers, for the same dev server reason as
  // the message route.
  await c.req.json<Record<string, unknown>>().catch(() => ({}))
  const room = await roomById(db, roomId)
  if (!room) return c.json({ error: 'not_found', message: 'That room is not here.' }, 404)

  const user = c.get('user')
  if (String(room.created_by) !== user.sub && !isAdmin(c.env, user, c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'Only the person who opened this room or a moderator can close it.' }, 403)
  }

  await db.prepare(`UPDATE rooms SET closed = 1 WHERE id = ?`).bind(roomId).run()
  const after = await roomById(db, roomId)
  return privateJson(c, { room: toRoom(after ?? {}, user.sub) })
})

rooms.delete('/:id/messages/:messageId', async (c) => {
  const db = c.get('db')
  const roomId = c.req.param('id')
  const messageId = c.req.param('messageId')
  const message = await db
    .prepare(`SELECT id, author_sub FROM room_messages WHERE id = ? AND room_id = ? AND hidden = 0`)
    .bind(messageId, roomId)
    .first<{ id: string; author_sub: string }>()
  if (!message) return c.json({ error: 'not_found', message: 'That message is already gone.' }, 404)

  const user = c.get('user')
  if (message.author_sub !== user.sub && !isAdmin(c.env, user, c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'You can remove your own message. A moderator can remove any.' }, 403)
  }

  await db.prepare(`UPDATE room_messages SET hidden = 1 WHERE id = ?`).bind(messageId).run()
  return privateJson(c, { ok: true })
})
