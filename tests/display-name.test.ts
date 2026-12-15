// The display name a member chooses for rooms, against the real routes and
// real SQL. D1 is swapped for an in-memory SQLite database with the same small
// API, as in tests/rooms.test.ts. The development user on localhost is always
// dev-user, so a second member is seeded directly in the tables.
import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, it } from 'bun:test'

import type { Me, Room, RoomMessage } from '../src/shared/types'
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
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user' } as unknown as Env
  await ensureSchema(env.DB)
})

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init), env, {} as ExecutionContext)

const send = (path: string, body: unknown, method = 'PATCH', origin = 'http://localhost') =>
  call(path, { method, headers: { 'content-type': 'application/json', Origin: origin }, body: JSON.stringify(body) })

const me = async (): Promise<Me> => (await (await call('/api/me')).json()) as Me

const rename = (name: unknown) => send('/api/me/name', { name })

async function createRoom(): Promise<Room> {
  const res = await send('/api/rooms', { name: 'Evening check-in', topic: 'A calm place to say how the day went.' }, 'POST')
  expect(res.status).toBe(200)
  return ((await res.json()) as { room: Room }).room
}

describe('the display name in Settings', () => {
  it('saves a trimmed name with collapsed spaces and /me returns it', async () => {
    const res = await rename('  Pat   Lee  ')
    expect(res.status).toBe(200)
    expect(((await res.json()) as { name: string }).name).toBe('Pat Lee')

    const body = await me()
    expect(body.user.name).toBe('Pat Lee')

    const stored = await env.DB.prepare(`SELECT display_name FROM users WHERE owner_sub = 'dev-user'`).first<{ display_name: string }>()
    expect(stored?.display_name).toBe('Pat Lee')
  })

  it('goes back to the sign-in name when the name is cleared', async () => {
    await rename('Pat Lee')
    expect((await me()).user.name).toBe('Pat Lee')
    const res = await rename('   ')
    expect(res.status).toBe(200)
    expect(((await res.json()) as { name: string }).name).toBe('Local development user')
    expect((await me()).user.name).toBe('Local development user')
    expect((await me()).user.signInName).toBe('Local development user')
    const stored = await env.DB.prepare(`SELECT display_name FROM users WHERE owner_sub = 'dev-user'`).first<{ display_name: string | null }>()
    expect(stored?.display_name).toBeNull()
  })

  it('refuses a short name, a long name, a newline, control and invisible characters, and staff words', async () => {
    const bad: unknown[] = [
      'a',
      'x'.repeat(41),
      'Pat\nLee',
      'Pat\u0000Lee',
      '\u200B\u200B',
      'Admin\u202E evil',
      'KINTHOS Moderator',
      'Ａｄｍｉｎ',
      '!!',
      'admin',
      42,
      null,
    ]
    for (const name of bad) {
      const res = await rename(name)
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe('name')
    }
    // Nothing was stored, so /me still shows the sign-in name.
    expect((await me()).user.name).toBe('Local development user')
  })

  it('refuses a cross-origin save', async () => {
    const res = await send('/api/me/name', { name: 'Pat Lee' }, 'PATCH', 'https://evil.example')
    expect(res.status).toBe(403)
    expect((await me()).user.name).toBe('Local development user')
  })
})

describe('the display name in rooms', () => {
  it('uses the chosen name on a room opened after the change', async () => {
    await rename('Pat Lee')
    const room = await createRoom()
    expect(room.createdBy).toBe('Pat Lee')
  })

  it('uses the current name on a message posted after a later change', async () => {
    await rename('Pat Lee')
    const room = await createRoom()
    await rename('Sam Rivers')
    const res = await send(`/api/rooms/${room.id}/messages`, { body: 'Hello from Sam.' }, 'POST')
    expect(res.status).toBe(201)
    expect(((await res.json()) as { message: RoomMessage }).message.author).toBe('Sam Rivers')

    // A message keeps the name it was posted with.
    const page = (await (await call(`/api/rooms/${room.id}`)).json()) as { room: Room; messages: RoomMessage[] }
    expect(page.messages[0].author).toBe('Sam Rivers')
    expect(page.room.createdBy).toBe('Pat Lee')
  })

  it("leaves another member's name and posts alone", async () => {
    // The test harness can sign in only as dev-user, so the other member is
    // seeded with a stored display name and an existing post.
    const at = Date.now()
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO users (owner_sub, created_at, display_name) VALUES ('other-user', ?, 'Other person')`).bind(at),
      env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES ('m-other', 'room-x', 'other-user', 'Other person', 'Hello.', ?)`).bind(at),
    ])
    await rename('Pat Lee')

    const other = await env.DB.prepare(`SELECT display_name FROM users WHERE owner_sub = 'other-user'`).first<{ display_name: string | null }>()
    expect(other?.display_name).toBe('Other person')
    const post = await env.DB.prepare(`SELECT author_name FROM room_messages WHERE id = 'm-other'`).first<{ author_name: string }>()
    expect(post?.author_name).toBe('Other person')
    expect((await me()).user.name).toBe('Pat Lee')
  })

  it('writes the effective name into the account export', async () => {
    await rename('Pat Lee')
    const res = await call('/api/account/export')
    expect(res.status).toBe(200)
    const body = (await res.json()) as { account: { name?: string; signInName?: string } }
    expect(body.account.name).toBe('Pat Lee')
    expect(body.account.signInName).toBe('Local development user')
  })
})
