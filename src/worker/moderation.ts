// Flagged room messages. A member reports a message, the report lands in a
// queue for a moderator, and only a moderator can take the message down. The
// report keeps a copy of the text, so the queue still shows what was flagged
// after the message is hidden.
//
// Limits mirror the resource report route: one report per message per reason
// per day, and one cap for the whole app.

import { Hono } from 'hono'

import { MESSAGE_REPORT_REASONS } from '../shared/config'
import type { ModerationReport } from '../shared/types'
import { privateJson } from './auth'
import { id, now } from './db'
import type { AppContext } from './env'
import { isAdmin } from './reviews'

const REASONS: readonly string[] = MESSAGE_REPORT_REASONS.map((reason) => reason.id)

/** Reports allowed across the app in one day. */
const DAILY_CAP = 20

type Row = Record<string, unknown>

const toReport = (row: Row): ModerationReport => ({
  id: String(row.id),
  roomId: String(row.room_id),
  roomName: (row.room_name as string | null) ?? null,
  messageId: String(row.message_id),
  author: (row.author_name as string | null) || null,
  excerpt: String(row.excerpt),
  reason: String(row.reason),
  details: String(row.details),
  status: String(row.status),
  createdAt: Number(row.created_at),
})

export const reportMessage = new Hono<AppContext>()

reportMessage.post('/', async (c) => {
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')
  const roomId = text('roomId')
  const messageId = text('messageId')
  const reason = text('reason')
  const details = text('details').slice(0, 300)
  const user = c.get('user')
  const db = c.get('db')

  if (!roomId || !messageId) return c.json({ error: 'message', message: 'Open the room and pick a message first.' }, 400)
  if (!REASONS.includes(reason)) return c.json({ error: 'reason', message: 'Choose what is wrong with this message.' }, 400)
  if (reason === 'other' && details.length < 5) return c.json({ error: 'details', message: 'Say what is wrong in a few words.' }, 400)

  const message = await db
    .prepare(`SELECT id, room_id, author_sub, author_name, body, hidden FROM room_messages WHERE id = ? AND room_id = ?`)
    .bind(messageId, roomId)
    .first<Row>()
  if (!message || Number(message.hidden)) return c.json({ error: 'not_found', message: 'That message is no longer in the room.' }, 404)
  if (String(message.author_sub) === user.sub) return c.json({ error: 'own_message', message: 'You cannot report your own message.' }, 400)

  const dayAgo = now() - 86_400_000
  const same = await db
    .prepare(`SELECT COUNT(*) AS n FROM moderation_reports WHERE message_id = ? AND reason = ? AND details = ? AND created_at > ?`)
    .bind(messageId, reason, details, dayAgo)
    .first<{ n: number }>()
  if (Number(same?.n ?? 0) > 0) return c.json({ ok: true, duplicate: true })

  const cap = await db.prepare(`SELECT COUNT(*) AS n FROM moderation_reports WHERE created_at > ?`).bind(dayAgo).first<{ n: number }>()
  if (Number(cap?.n ?? 0) >= DAILY_CAP) {
    return c.json({ error: 'too_many', message: 'The moderation queue is full for today. A moderator will see what arrived.' }, 429)
  }

  await db
    .prepare(
      `INSERT INTO moderation_reports (id, room_id, message_id, author_name, excerpt, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id(), roomId, messageId, String(message.author_name), String(message.body).slice(0, 200), reason, details, now())
    .run()

  return c.json({ ok: true }, 201)
})

export const adminModeration = new Hono<AppContext>()

adminModeration.use('*', async (c, next) => {
  if (!isAdmin(c.env, c.get('user'), c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'Only a moderator can review flagged messages.' }, 403)
  }
  await next()
})

adminModeration.get('/reports', async (c) => {
  const rows = await c
    .get('db')
    .prepare(
      `SELECT m.id, m.room_id, m.message_id, m.author_name, m.excerpt, m.reason, m.details, m.status, m.created_at, r.name AS room_name
       FROM moderation_reports m LEFT JOIN rooms r ON r.id = m.room_id
       WHERE m.status = 'open' ORDER BY m.created_at DESC LIMIT 100`,
    )
    .all()
  return privateJson(c, { items: rows.results.map((row) => toReport(row as Row)) })
})

adminModeration.patch('/reports/:id', async (c) => {
  const result = await c.get('db').prepare(`UPDATE moderation_reports SET status = 'closed' WHERE id = ?`).bind(c.req.param('id')).run()
  if (!result.meta.changes) return c.json({ error: 'not_found', message: 'That report is no longer in the queue.' }, 404)
  return privateJson(c, { ok: true })
})

adminModeration.post('/reports/:id/hide', async (c) => {
  const db = c.get('db')
  const report = await db.prepare(`SELECT id, message_id FROM moderation_reports WHERE id = ?`).bind(c.req.param('id')).first<Row>()
  if (!report) return c.json({ error: 'not_found', message: 'That report is no longer in the queue.' }, 404)
  await db.batch([
    db.prepare(`UPDATE room_messages SET hidden = 1 WHERE id = ?`).bind(String(report.message_id)),
    db.prepare(`UPDATE moderation_reports SET status = 'closed' WHERE id = ?`).bind(String(report.id)),
  ])
  return privateJson(c, { ok: true })
})
