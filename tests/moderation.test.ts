// The real moderation routes against real SQL. D1 is swapped for an in-memory
// SQLite database with the same small API, as in tests/ledger.test.ts. The
// routes, the validation, the daily cap and the admin gate are the shipping
// ones. The app here mounts only these routes, so a sibling feature cannot
// change the result.

import { Database } from 'bun:sqlite'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it } from 'bun:test'

import type { FreebuffUser } from '@freebuff/auth'

import type { ModerationReport } from '../src/shared/types'
import { ensureSchema } from '../src/worker/db'
import type { AppContext, Env } from '../src/worker/env'
import { adminModeration, reportMessage } from '../src/worker/moderation'

type Result = { success: true; meta: { changes: number }; results?: unknown[] }

function makeD1(): D1Database {
  const sqlite = new Database(':memory:')
  const statement = (sql: string, params: unknown[]) =>
    ({
      bind: (...next: unknown[]) => statement(sql, next),
      first: async () => sqlite.query(sql).get(...(params as never[])) ?? null,
      all: async () => ({ success: true, results: sqlite.query(sql).all(...(params as never[])) }),
      run: async (): Promise<Result> => {
        const info = sqlite.query(sql).run(...(params as never[]))
        return { success: true, meta: { changes: Number(info.changes) } }
      },
    }) as unknown as D1PreparedStatement
  return {
    prepare: (sql: string) => statement(sql, []),
    batch: async (list: D1PreparedStatement[]) => Promise.all(list.map((one) => (one as unknown as { run(): Promise<Result> }).run())),
  } as unknown as D1Database
}

const MODERATOR: FreebuffUser = { sub: 'mod-user', name: 'Mod', email: 'mod@example.org', email_verified: true }
const MEMBER: FreebuffUser = { sub: 'member-1', name: 'Member', email: 'member@example.org', email_verified: true }

let env: Env
let app: Hono<AppContext>

/** A tiny host for the two real routers, with a chosen signed-in user. */
function makeApp(user: FreebuffUser = MEMBER) {
  const test = new Hono<AppContext>()
  test.use('*', async (c, next) => {
    c.set('user', user)
    c.set('db', c.env.DB as D1Database)
    await next()
  })
  test.route('/api/reports', reportMessage)
  test.route('/api/admin/moderation', adminModeration)
  return test
}

const call = (path: string, init: RequestInit = {}) =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', Origin: 'http://localhost', ...(init.headers ?? {}) },
    }),
    env,
    {} as ExecutionContext,
  )

const report = (body: Record<string, unknown>) => call('/api/reports', { method: 'POST', body: JSON.stringify(body) })
const queue = async () => ((await (await call('/api/admin/moderation/reports')).json()) as { items: ModerationReport[] }).items

beforeEach(async () => {
  env = {
    DB: makeD1(),
    ADMIN_EMAILS: 'mod@example.org',
    KEY_ENCRYPTION_SECRET: 'test-secret-that-is-at-least-32-chars-long',
  } as unknown as Env
  app = makeApp()
  await ensureSchema(env.DB)
  await env.DB.prepare(`INSERT INTO rooms (id, name, topic, created_by, created_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind('room-1', 'Test room', 'A room used by the moderation test only.', 'author-1', 'Sam', Date.now())
    .run()
  await env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind('msg-1', 'room-1', 'author-1', 'Sam', 'A message a member flagged in the test.', Date.now())
    .run()
})

describe('flagging a room message', () => {
  it('stores a report and shows it to a moderator with the room, author and text', async () => {
    const res = await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'harmful', details: 'It reads as a threat.' })
    expect(res.status).toBe(201)

    app = makeApp(MODERATOR)
    const items = await queue()
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      roomId: 'room-1',
      roomName: 'Test room',
      messageId: 'msg-1',
      author: 'Sam',
      excerpt: 'A message a member flagged in the test.',
      reason: 'harmful',
      details: 'It reads as a threat.',
      status: 'open',
    })
  })

  it('refuses a missing reason, a bare other and an empty message id', async () => {
    expect((await report({ roomId: 'room-1', messageId: 'msg-1', reason: '' })).status).toBe(400)
    expect((await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'wrong_number' })).status).toBe(400)
    expect((await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'other', details: 'no' })).status).toBe(400)
    expect((await report({ roomId: 'room-1', reason: 'spam' })).status).toBe(400)
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM moderation_reports`).first<{ n: number }>()
    expect(Number(row?.n)).toBe(0)
  })

  it('refuses a report on a message outside the room or already hidden', async () => {
    const missing = await report({ roomId: 'room-1', messageId: 'no-such-message', reason: 'spam' })
    expect(missing.status).toBe(404)

    await env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at, hidden) VALUES (?, ?, ?, ?, ?, ?, 1)`)
      .bind('msg-hidden', 'room-1', 'author-1', 'Sam', 'This one is already hidden.', Date.now())
      .run()
    expect((await report({ roomId: 'room-1', messageId: 'msg-hidden', reason: 'spam' })).status).toBe(404)
  })

  it('refuses a report on your own message', async () => {
    await env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind('msg-own', 'room-1', MEMBER.sub, 'Member', 'A message written by the reporter.', Date.now())
      .run()
    const res = await report({ roomId: 'room-1', messageId: 'msg-own', reason: 'spam' })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toBe('own_message')
  })

  it('answers a repeat inside a day as a duplicate without a second row', async () => {
    await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'crisis', details: 'Someone should check on this person.' })
    const again = await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'crisis', details: 'Someone should check on this person.' })
    expect(again.status).toBe(200)
    expect(((await again.json()) as { duplicate: boolean }).duplicate).toBe(true)
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM moderation_reports`).first<{ n: number }>()
    expect(Number(row?.n)).toBe(1)
  })

  it('stops at 20 reports a day across the app', async () => {
    const at = Date.now()
    for (let i = 0; i < 20; i++) {
      await env.DB.prepare(`INSERT INTO moderation_reports (id, room_id, message_id, author_name, excerpt, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(`filler-${i}`, 'room-1', `filler-msg-${i}`, 'Sam', 'filler', 'spam', '', at)
        .run()
    }
    const blocked = await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'spam' })
    expect(blocked.status).toBe(429)
    expect(((await blocked.json()) as { error: string }).error).toBe('too_many')
  })
})

describe('the moderation queue', () => {
  it('refuses every admin route to a member who is not a moderator', async () => {
    await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'spam' })
    app = makeApp(MEMBER)
    expect((await call('/api/admin/moderation/reports')).status).toBe(403)
    expect((await call('/api/admin/moderation/reports/any', { method: 'PATCH' })).status).toBe(403)
    expect((await call('/api/admin/moderation/reports/any/hide', { method: 'POST' })).status).toBe(403)
  })

  it('closes a report and drops it from the open queue', async () => {
    await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'spam' })
    app = makeApp(MODERATOR)
    const [first] = await queue()
    expect((await call(`/api/admin/moderation/reports/${first.id}`, { method: 'PATCH' })).status).toBe(200)
    expect(await queue()).toHaveLength(0)
    // The message itself is untouched by a close.
    const row = await env.DB.prepare(`SELECT hidden FROM room_messages WHERE id = ?`).bind('msg-1').first<{ hidden: number }>()
    expect(Number(row?.hidden)).toBe(0)
  })

  it('hides the reported message and closes the report at the same time', async () => {
    await report({ roomId: 'room-1', messageId: 'msg-1', reason: 'private_info', details: 'It names a real person.' })
    app = makeApp(MODERATOR)
    const [first] = await queue()
    expect((await call(`/api/admin/moderation/reports/${first.id}/hide`, { method: 'POST' })).status).toBe(200)

    const row = await env.DB.prepare(`SELECT hidden FROM room_messages WHERE id = ?`).bind('msg-1').first<{ hidden: number }>()
    expect(Number(row?.hidden)).toBe(1)
    expect(await queue()).toHaveLength(0)

    const kept = await env.DB.prepare(`SELECT status, excerpt FROM moderation_reports WHERE id = ?`).bind(first.id).first<{ status: string; excerpt: string }>()
    expect(kept?.status).toBe('closed')
    expect(kept?.excerpt).toBe('A message a member flagged in the test.')
  })

  it('answers 404 for a report that is not in the queue', async () => {
    app = makeApp(MODERATOR)
    expect((await call('/api/admin/moderation/reports/missing', { method: 'PATCH' })).status).toBe(404)
    expect((await call('/api/admin/moderation/reports/missing/hide', { method: 'POST' })).status).toBe(404)
  })
})
