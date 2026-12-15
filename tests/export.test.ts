// The real export route against real SQL. D1 is swapped for an in-memory
// SQLite database with the same small API, as in tests/ledger.test.ts. The
// route, the auth middleware and the schema are the shipping ones.

import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, it } from 'bun:test'

import { ensureSchema } from '../src/worker/db'
import type { Env } from '../src/worker/env'
import app from '../src/worker/index'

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

let env: Env

beforeEach(async () => {
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user', KEY_ENCRYPTION_SECRET: 'test-secret-that-is-at-least-32-chars-long' } as unknown as Env
  const db = env.DB
  await ensureSchema(db)
  const at = Date.now()

  // The local development user on loopback is dev-user.
  await db.batch([
    db.prepare(`INSERT INTO conversations (id, owner_sub, title, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).bind('chat-own', 'dev-user', 'Own chat', 'openai/gpt-oss-20b', at, at + 10),
    db.prepare(`INSERT INTO conversations (id, owner_sub, title, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).bind('chat-other', 'other-user', 'Other chat', 'openai/gpt-oss-20b', at, at + 20),
    db.prepare(`INSERT INTO messages (id, owner_sub, conversation_id, role, content, model, interrupted, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind('m-1', 'dev-user', 'chat-own', 'user', 'My own private question', null, 0, at),
    db.prepare(`INSERT INTO messages (id, owner_sub, conversation_id, role, content, model, interrupted, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind('m-2', 'dev-user', 'chat-own', 'assistant', 'My own reply', 'openai/gpt-oss-20b', 1, at + 1),
    db.prepare(`INSERT INTO messages (id, owner_sub, conversation_id, role, content, model, interrupted, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind('m-3', 'other-user', 'chat-other', 'user', 'Other secret text', null, 0, at + 2),
    db.prepare(`INSERT INTO rooms (id, name, topic, created_by, created_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind('room-own', 'Own room', 'A room the member opened in the test.', 'dev-user', 'Local development user', at),
    db.prepare(`INSERT INTO rooms (id, name, topic, created_by, created_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind('room-other', 'Other room', 'A room another member opened in the test.', 'other-user', 'Other person', at),
    db.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at, hidden) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind('rm-1', 'room-own', 'dev-user', 'Local development user', 'My room post', at, 0),
    db.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at, hidden) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind('rm-2', 'room-other', 'dev-user', 'Local development user', 'My post in another room', at + 1, 1),
    db.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at, hidden) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind('rm-3', 'room-own', 'other-user', 'Other person', 'Someone else post', at + 2, 0),
    // A stored member key: none of these values may appear in the export.
    db
      .prepare(`INSERT INTO member_keys (owner_sub, provider, base_url, iv, ciphertext, last4, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind('dev-user', 'openai', 'https://api.openai.com/v1', 'IV-NEVER-EXPORT', 'CIPHERTEXT-NEVER-EXPORT', 'Q7Q7', at),
  ])
})

const call = (path: string, init: RequestInit = {}, url = 'http://localhost') =>
  app.fetch(new Request(`${url}${path}`, init), env, {} as ExecutionContext)

type ExportBody = {
  format: string
  exportedAt: string
  account: { id: string; name?: string; email?: string }
  usage: { used: number; limit: number; resetsAt: number }
  conversations: { id: string; title: string; model: string; messages: { id: string; role: string; content: string; interrupted: boolean }[] }[]
  rooms: { id: string; name: string; topic: string; closed: boolean }[]
  roomMessages: { id: string; roomId: string; roomName: string | null; body: string; hidden: boolean }[]
}

describe('data export', () => {
  it('returns the member own chats, messages, rooms and usage as a named JSON file', async () => {
    const res = await call('/api/account/export')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type') ?? '').toContain('application/json')
    expect(res.headers.get('content-disposition') ?? '').toMatch(/^attachment; filename="kinthos-export-\d{4}-\d{2}-\d{2}\.json"$/)
    expect(res.headers.get('cache-control') ?? '').toContain('no-store')

    const body = (await res.json()) as ExportBody
    expect(body.format).toBe('kinthos-export-v1')
    expect(Number.isNaN(Date.parse(body.exportedAt))).toBe(false)
    expect(body.account.id).toBe('dev-user')
    expect(typeof body.usage.used).toBe('number')
    expect(body.usage.limit).toBeGreaterThan(0)
    expect(typeof body.usage.resetsAt).toBe('number')

    expect(body.conversations).toHaveLength(1)
    expect(body.conversations[0].title).toBe('Own chat')
    expect(body.conversations[0].messages.map((m) => m.content)).toEqual(['My own private question', 'My own reply'])
    expect(body.conversations[0].messages[1].interrupted).toBe(true)

    expect(body.rooms.map((r) => r.name)).toEqual(['Own room'])
    expect(body.roomMessages.map((m) => m.body)).toEqual(['My room post', 'My post in another room'])
    expect(body.roomMessages.find((m) => m.id === 'rm-2')).toMatchObject({ roomName: 'Other room', hidden: true })
  })

  it('leaves out another member data and every piece of the stored key', async () => {
    const res = await call('/api/account/export')
    const text = await res.text()
    for (const secret of ['Other chat', 'Other secret text', 'Someone else post', 'CIPHERTEXT-NEVER-EXPORT', 'IV-NEVER-EXPORT', 'Q7Q7', 'sk-']) {
      expect(text).not.toContain(secret)
    }
    expect(text).not.toContain('ciphertext')
    expect(text).not.toContain('last4')
    // A room the member did not open is not in the rooms list. Their own post
    // inside it still names that room, because the post is theirs.
    const body = JSON.parse(text) as ExportBody
    expect(body.rooms.map((r) => r.id)).toEqual(['room-own'])
  })

  it('refuses a request with no signed-in user the same way as the other account routes', async () => {
    // A non-loopback request with no auth configured has no user at all.
    const anonymous = await call('/api/account/export', {}, 'http://example.org')
    expect(anonymous.status).toBe(401)
    const me = await call('/api/me', {}, 'http://example.org')
    expect(me.status).toBe(401)
    // Mutations keep the same-origin gate, as DELETE /api/account did before.
    const crossOrigin = await call('/api/account', { method: 'DELETE', headers: { Origin: 'https://evil.example' } })
    expect(crossOrigin.status).toBe(403)
  })

  it('follows the same read rule as /api/me for a foreign Origin header', async () => {
    // Reads are not origin-gated in requireUser, and the response carries no
    // CORS header, so another site cannot read it from a browser.
    const me = await call('/api/me', { headers: { Origin: 'https://evil.example' } })
    expect(me.status).toBe(200)
    const exported = await call('/api/account/export', { headers: { Origin: 'https://evil.example' } })
    expect(exported.status).toBe(200)
    expect(exported.headers.get('access-control-allow-origin')).toBeNull()
  })
})
