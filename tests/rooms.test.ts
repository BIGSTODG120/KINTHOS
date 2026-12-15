// Group rooms against the real routes and real SQL. D1 is swapped for an
// in-memory SQLite database with the same small API, as in the ledger test.

import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, it } from 'bun:test'

import type { Room, RoomMessage } from '../src/shared/types'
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

beforeEach(() => {
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user' } as unknown as Env
})

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init), env, {} as ExecutionContext)

const post = (path: string, body: unknown, method = 'POST', origin = 'http://localhost') =>
  call(path, { method, headers: { 'content-type': 'application/json', Origin: origin }, body: JSON.stringify(body) })

const name = 'Evening check-in'
const topic = 'A calm place to say how the day went and hear someone else.'

async function createRoom(): Promise<Room> {
  const res = await post('/api/rooms', { name, topic })
  expect(res.status).toBe(200)
  return ((await res.json()) as { room: Room }).room
}

describe('opening a room', () => {
  it('saves the trimmed name and topic and starts empty', async () => {
    const room = await createRoom()
    expect(room).toMatchObject({ name, topic, closed: false, messageCount: 0, lastAt: null })
    expect(room.createdBy).toBe('Local development user')
    // The server marks the room as the member's own, so the page never guesses
    // from a display name that another member can share.
    expect(room.own).toBe(true)

    const list = (await (await call('/api/rooms')).json()) as { items: Room[] }
    expect(list.items).toHaveLength(1)
    expect(list.items[0].id).toBe(room.id)
    expect(list.items[0].own).toBe(true)
  })

  it('refuses a short name, a short topic and another site', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ name: 'ab' }, 'name'],
      [{ name: '   ' }, 'name'],
      [{ name: 'x'.repeat(61) }, 'name'],
      [{ topic: 'too short' }, 'topic'],
      [{ topic: 'y'.repeat(301) }, 'topic'],
    ]
    for (const [patch, field] of cases) {
      const res = await post('/api/rooms', { name, topic, ...patch })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe(field)
    }
    expect((await post('/api/rooms', { name, topic }, 'POST', 'https://evil.example')).status).toBe(403)
    const list = (await (await call('/api/rooms')).json()) as { items: Room[] }
    expect(list.items).toEqual([])
  })

  it('stops at three rooms a day for one member', async () => {
    await createRoom()
    await createRoom()
    await createRoom()
    const fourth = await post('/api/rooms', { name: 'A fourth room', topic: 'This one should be refused by the daily cap.' })
    expect(fourth.status).toBe(429)
  })
})

describe('reading and writing messages', () => {
  it('keeps messages in order and marks the writer as own', async () => {
    const room = await createRoom()
    for (const body of ['First thought.', 'Second thought.']) {
      const res = await post(`/api/rooms/${room.id}/messages`, { body })
      expect(res.status).toBe(201)
    }

    const page = (await (await call(`/api/rooms/${room.id}`)).json()) as { room: Room; messages: RoomMessage[] }
    expect(page.messages.map((m) => m.body)).toEqual(['First thought.', 'Second thought.'])
    expect(page.messages.every((m) => m.own)).toBe(true)
    expect(page.room.messageCount).toBe(2)
    expect(page.room.lastAt).not.toBeNull()

    const list = (await (await call('/api/rooms')).json()) as { items: Room[] }
    expect(list.items[0].messageCount).toBe(2)
  })

  it('shows a message from another member as not own', async () => {
    const room = await createRoom()
    await env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES ('m-other', ?, 'other-user', 'Another member', 'Hello from the other side.', ?)`)
      .bind(room.id, Date.now())
      .run()
    const page = (await (await call(`/api/rooms/${room.id}`)).json()) as { messages: RoomMessage[] }
    expect(page.messages).toHaveLength(1)
    expect(page.messages[0]).toMatchObject({ author: 'Another member', own: false })
  })

  it('refuses an empty message and one over 2000 characters', async () => {
    const room = await createRoom()
    expect((await post(`/api/rooms/${room.id}/messages`, { body: '   ' })).status).toBe(400)
    expect((await post(`/api/rooms/${room.id}/messages`, { body: 'z'.repeat(2001) })).status).toBe(400)
  })

  it('slows a member down after ten messages in a minute', async () => {
    const room = await createRoom()
    for (let i = 0; i < 10; i++) {
      expect((await post(`/api/rooms/${room.id}/messages`, { body: `Message ${i}` })).status).toBe(201)
    }
    const blocked = await post(`/api/rooms/${room.id}/messages`, { body: 'One too many.' })
    expect(blocked.status).toBe(429)
    expect(((await blocked.json()) as { error: string }).error).toBe('slow_down')
  })

  it('answers 404 for an unknown room and a cross-origin post', async () => {
    expect((await call('/api/rooms/not-a-room')).status).toBe(404)
    expect((await call('/api/rooms/not-a-room/messages', { method: 'POST', headers: { 'content-type': 'application/json', Origin: 'http://localhost' }, body: '{}' })).status).toBe(404)
    const room = await createRoom()
    expect((await post(`/api/rooms/${room.id}/messages`, { body: 'Hello.' }, 'POST', 'https://evil.example')).status).toBe(403)
  })
})

describe('closing a room', () => {
  it('lets the creator close it, and a closed room refuses new messages but still reads', async () => {
    const room = await createRoom()
    await post(`/api/rooms/${room.id}/messages`, { body: 'One last thought.' })
    const closed = await call(`/api/rooms/${room.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', Origin: 'http://localhost' }, body: JSON.stringify({ closed: true }) })
    expect(closed.status).toBe(200)
    expect(((await closed.json()) as { room: Room }).room.closed).toBe(true)

    const list = (await (await call('/api/rooms')).json()) as { items: Room[] }
    expect(list.items).toEqual([])

    expect((await post(`/api/rooms/${room.id}/messages`, { body: 'Can anyone hear me?' })).status).toBe(403)
    const page = (await (await call(`/api/rooms/${room.id}`)).json()) as { messages: RoomMessage[] }
    expect(page.messages).toHaveLength(1)
  })

  it('refuses a member who did not open the room and has no moderator list', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    const room = await createRoom()
    await env.DB.prepare(`UPDATE rooms SET created_by = 'other-user' WHERE id = ?`).bind(room.id).run()
    const res = await call(`/api/rooms/${room.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', Origin: 'http://localhost' }, body: JSON.stringify({ closed: true }) })
    expect(res.status).toBe(403)
  })

  it('lets a moderator close a room they did not open', async () => {
    const room = await createRoom()
    await env.DB.prepare(`UPDATE rooms SET created_by = 'other-user' WHERE id = ?`).bind(room.id).run()
    const res = await call(`/api/rooms/${room.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', Origin: 'http://localhost' }, body: JSON.stringify({ closed: true }) })
    expect(res.status).toBe(200)
  })
})

describe('inviting people to a room', () => {
  it('makes one code per room and keeps it', async () => {
    const room = await createRoom()
    const first = await post(`/api/rooms/${room.id}/invite`, {})
    expect(first.status).toBe(200)
    const link = (await first.json()) as { code: string; url: string }
    expect(link.code).toMatch(/^[A-Za-z0-9]{12}$/)
    expect(link.url).toBe(`http://localhost/rooms/join/${link.code}`)

    const second = (await (await post(`/api/rooms/${room.id}/invite`, {})).json()) as { code: string; url: string }
    expect(second.code).toBe(link.code)

    // The code opens the same room for a signed-in member.
    const opened = await call(`/api/rooms/by-code/${link.code}`)
    expect(opened.status).toBe(200)
    expect(((await opened.json()) as { room: Room }).room.id).toBe(room.id)
  })

  it('refuses a member who did not open the room', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    const room = await createRoom()
    await env.DB.prepare(`UPDATE rooms SET created_by = 'other-user' WHERE id = ?`).bind(room.id).run()
    const res = await post(`/api/rooms/${room.id}/invite`, {})
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: string }).error).toBe('forbidden')
  })

  it('answers 404 for a wrong code and for a closed room', async () => {
    const room = await createRoom()
    const { code } = (await (await post(`/api/rooms/${room.id}/invite`, {})).json()) as { code: string }

    expect((await call('/api/rooms/by-code/not-a-real-code-0000')).status).toBe(404)
    expect((await call('/api/rooms/by-code/short')).status).toBe(404)

    await env.DB.prepare(`UPDATE rooms SET closed = 1 WHERE id = ?`).bind(room.id).run()
    expect((await call(`/api/rooms/by-code/${code}`)).status).toBe(404)
    const inviteClosed = await post(`/api/rooms/${room.id}/invite`, {})
    expect(inviteClosed.status).toBe(403)
    expect(((await inviteClosed.json()) as { error: string }).error).toBe('closed')
  })
})

describe('taking a message down', () => {
  it('removes the writer own message from the room', async () => {
    const room = await createRoom()
    const made = (await (await post(`/api/rooms/${room.id}/messages`, { body: 'Please remove this.' })).json()) as { message: RoomMessage }
    const removed = await call(`/api/rooms/${room.id}/messages/${made.message.id}`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })
    expect(removed.status).toBe(200)
    const page = (await (await call(`/api/rooms/${room.id}`)).json()) as { messages: RoomMessage[] }
    expect(page.messages).toEqual([])
  })

  it('refuses a member removing a message they did not write', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    const room = await createRoom()
    await env.DB.prepare(`INSERT INTO room_messages (id, room_id, author_sub, author_name, body, created_at) VALUES ('m-other', ?, 'other-user', 'Another member', 'Not mine to remove.', ?)`)
      .bind(room.id, Date.now())
      .run()
    expect((await call(`/api/rooms/${room.id}/messages/m-other`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })).status).toBe(403)
    // A second delete of a hidden message is a 404, not a second success.
    await env.DB.prepare(`UPDATE room_messages SET hidden = 1 WHERE id = 'm-other'`).run()
    expect((await call(`/api/rooms/${room.id}/messages/m-other`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })).status).toBe(404)
    expect((await call(`/api/rooms/${room.id}/messages/missing`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })).status).toBe(404)
  })
})
