// The real routes against real SQL. The Worker runs on Hono and D1, so the
// test swaps D1 for an in-memory SQLite database with the same small API. The
// SQL, the validation, the admin gate and the date stamp are the shipping ones.

import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, it } from 'bun:test'

import { REVIEWED_ON } from '../src/shared/resources'
import type { Env } from '../src/worker/env'
import app from '../src/worker/index'

const today = () => new Date().toISOString().slice(0, 10)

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
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user', KEY_ENCRYPTION_SECRET: 'test-secret-that-is-at-least-32-chars-long' } as unknown as Env
})

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init), env, {} as ExecutionContext)
const send = (body: unknown, method = 'PUT', origin = 'http://localhost') =>
  call('/api/admin/reviews', { method, headers: { 'content-type': 'application/json', Origin: origin }, body: JSON.stringify(body) })

const entry = {
  scope: 'NC',
  name: 'Wake County crisis line',
  what: 'A local line that answers calls from Wake County residents at any hour.',
  url: 'https://example.org/crisis',
  phone: '919-555-0100',
  text: '',
  hours: '24 hours a day',
  reviewer: 'Ledger Test',
}

type PublicBody = { national: { name: string; reviewed: string }[]; states: Record<string, { id: string; name: string; scope: string; reviewer: string; reviewed: string }[]>; lastReview: string }

describe('public ledger', () => {
  it('seeds the four national entries with their review dates', async () => {
    const res = await call('/api/resources')
    expect(res.status).toBe(200)
    const body = (await res.json()) as PublicBody
    expect(body.national).toHaveLength(4)
    expect(body.national[0].name).toContain('988')
    for (const row of body.national) expect(row.reviewed).toBe(REVIEWED_ON)
    expect(body.states).toEqual({})
    expect(body.lastReview).toBe(REVIEWED_ON)
  })

  it('drops a removed entry from the public list', async () => {
    const created = await send(entry)
    expect(created.status).toBe(200)
    const { id } = (await created.json()) as { id: string }

    const live = (await (await call('/api/resources')).json()) as PublicBody
    expect(live.states.NC.map((row) => row.id)).toContain(id)

    const removed = await call(`/api/admin/reviews/${id}`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })
    expect(removed.status).toBe(200)

    const after = (await (await call('/api/resources')).json()) as PublicBody
    expect(after.states.NC ?? []).toEqual([])
  })
})

describe('saving an entry', () => {
  it('stamps today and the reviewer, and an edit is re-dated', async () => {
    const created = await send(entry)
    expect(created.status).toBe(200)
    const { id } = (await created.json()) as { id: string }

    const list = (await (await call('/api/resources')).json()) as PublicBody
    const saved = list.states.NC.find((row) => row.id === id)
    expect(saved).toMatchObject({ scope: 'NC', reviewer: 'Ledger Test', reviewed: today(), name: entry.name })
    expect(list.lastReview).toBe(today())

    const edited = await send({ ...entry, id, name: 'Wake County crisis line, updated' })
    expect(edited.status).toBe(200)
    const again = (await (await call('/api/resources')).json()) as PublicBody
    expect(again.states.NC[0].name).toBe('Wake County crisis line, updated')
    expect(again.states.NC[0].reviewed).toBe(today())
  })

  it('refuses a link that is not https', async () => {
    for (const url of ['http://example.org', 'javascript:alert(1)', 'example.org', 'https://']) {
      const res = await send({ ...entry, url })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe('url')
    }
  })

  it('refuses a short answer, a missing reviewer, a bad scope and a bad number', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ name: '' }, 'name'],
      [{ what: 'too short' }, 'what'],
      [{ hours: '' }, 'hours'],
      [{ reviewer: '' }, 'reviewer'],
      [{ scope: 'ZZ' }, 'scope'],
      [{ scope: '' }, 'scope'],
      [{ phone: 'call us' }, 'phone'],
      [{ text: 'abc' }, 'text'],
    ]
    for (const [patch, field] of cases) {
      const res = await send({ ...entry, ...patch })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe(field)
    }
    const publicList = (await (await call('/api/resources')).json()) as PublicBody
    expect(publicList.states.NC ?? []).toEqual([])
  })
})

describe('who may change the ledger', () => {
  it('refuses a request from another site', async () => {
    const res = await send(entry, 'PUT', 'https://evil.example')
    expect(res.status).toBe(403)
  })

  it('refuses every request when no admin is listed', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const res = await call('/api/admin/reviews', {
        method,
        headers: { 'content-type': 'application/json', Origin: 'http://localhost' },
        body: method === 'PUT' ? JSON.stringify(entry) : undefined,
      })
      expect(res.status).toBe(403)
    }
    const publicList = (await (await call('/api/resources')).json()) as PublicBody
    expect(publicList.states).toEqual({})
  })

  it('does not list a state the ledger knows nothing about', async () => {
    const body = (await (await call('/api/resources')).json()) as PublicBody
    expect(body.states.WY).toBeUndefined()
  })
})
