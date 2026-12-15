// The supporter directory routes against real SQL. The test mounts the same
// routers the Worker mounts, with the real requireUser and requireDb gates, and
// swaps D1 for in-memory SQLite with the same small API.

import { Database } from 'bun:sqlite'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it } from 'bun:test'

import type { Env } from '../src/worker/env'
import { requireUser } from '../src/worker/auth'
import { requireDb } from '../src/worker/db'
import type { AppContext } from '../src/worker/env'
import { adminSupporters, publicSupporters } from '../src/worker/supporters'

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

// The same mounting order as src/worker/index.ts: the public list before the
// signed-in api, then the admin router behind requireUser and requireDb.
const build = () => {
  const app = new Hono<AppContext>()
  publicSupporters(app)
  const api = new Hono<AppContext>()
  api.use('*', requireUser, requireDb)
  api.route('/admin/supporters', adminSupporters)
  app.route('/api', api)
  return app
}

const app = build()

let env: Env

beforeEach(() => {
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user' } as unknown as Env
})

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init), env, {} as ExecutionContext)

const send = (body: unknown, method = 'PUT', origin = 'http://localhost') =>
  call('/api/admin/supporters', { method, headers: { 'content-type': 'application/json', Origin: origin }, body: JSON.stringify(body) })

const person = {
  name: 'Alex Rivera',
  role: 'Peer support worker',
  credential: 'Certified Peer Support Specialist',
  credentialBody: 'North Carolina Peer Support Program',
  region: 'NC',
  bio: 'Shares lived experience with recovery and helps people find the next practical step.',
  contactKind: 'email',
  contact: 'alex@example.org',
  available: 'Weekdays, 6 pm to 9 pm ET',
  reviewer: 'Directory Test',
}

type ListBody = { items: { id: string; name: string; region: string; credentialBody: string; contactKind: string; reviewedOn: string; retired: boolean }[] }

describe('public supporter list', () => {
  it('starts empty and does not cache', async () => {
    const res = await call('/api/supporters')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(((await res.json()) as ListBody).items).toEqual([])
  })

  it('shows a saved person with camelCase fields and today’s date', async () => {
    const saved = await send(person)
    expect(saved.status).toBe(200)
    const { id } = (await saved.json()) as { id: string }

    const list = (await (await call('/api/supporters')).json()) as ListBody
    expect(list.items).toHaveLength(1)
    expect(list.items[0]).toMatchObject({
      id,
      name: person.name,
      region: 'NC',
      credentialBody: person.credentialBody,
      contactKind: 'email',
      reviewedOn: today(),
      retired: false,
    })
  })

  it('accepts US as a region and a phone contact', async () => {
    const saved = await send({ ...person, region: 'US', contactKind: 'phone', contact: '(919) 555-0100' })
    expect(saved.status).toBe(200)
    const list = (await (await call('/api/supporters')).json()) as ListBody
    expect(list.items[0]).toMatchObject({ region: 'US', contactKind: 'phone' })
  })

  it('re-dates an edited entry and keeps one row', async () => {
    const created = await send(person)
    const { id } = (await created.json()) as { id: string }
    const edited = await send({ ...person, id, role: 'Peer support lead' })
    expect(edited.status).toBe(200)
    const list = (await (await call('/api/supporters')).json()) as ListBody
    expect(list.items).toHaveLength(1)
    expect(list.items[0]).toMatchObject({ id, reviewedOn: today() })
    const admin = (await (await call('/api/admin/supporters')).json()) as ListBody
    expect(admin.items).toHaveLength(1)
  })
})

describe('checking a supporter entry', () => {
  it('refuses every bad field with its own code', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ name: '' }, 'name'],
      [{ name: 'x'.repeat(81) }, 'name'],
      [{ role: 'ab' }, 'role'],
      [{ credential: '' }, 'credential'],
      [{ credentialBody: '' }, 'credentialBody'],
      [{ region: 'ZZ' }, 'region'],
      [{ region: '' }, 'region'],
      [{ bio: 'too short' }, 'bio'],
      [{ contactKind: 'post' }, 'contactKind'],
      [{ contact: 'not-an-email' }, 'contact'],
      [{ contactKind: 'phone', contact: 'call me' }, 'contact'],
      [{ available: '' }, 'available'],
      [{ reviewer: '' }, 'reviewer'],
    ]
    for (const [patch, field] of cases) {
      const res = await send({ ...person, ...patch })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: string }).error).toBe(field)
    }
    const list = (await (await call('/api/supporters')).json()) as ListBody
    expect(list.items).toEqual([])
  })

  it('answers 404 for an unknown id on edit and on retire', async () => {
    expect((await send({ ...person, id: 'missing' })).status).toBe(404)
    expect((await call('/api/admin/supporters/missing', { method: 'DELETE', headers: { Origin: 'http://localhost' } })).status).toBe(404)
  })
})

describe('retiring a supporter', () => {
  it('leaves the public list and stays on the admin list', async () => {
    const created = await send(person)
    const { id } = (await created.json()) as { id: string }

    const removed = await call(`/api/admin/supporters/${id}`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })
    expect(removed.status).toBe(200)

    const publicList = (await (await call('/api/supporters')).json()) as ListBody
    expect(publicList.items).toEqual([])

    const admin = (await (await call('/api/admin/supporters')).json()) as ListBody
    expect(admin.items).toHaveLength(1)
    expect(admin.items[0]).toMatchObject({ id, retired: true })
  })

  it('puts a retired person back when an admin edits the entry', async () => {
    const created = await send(person)
    const { id } = (await created.json()) as { id: string }
    await call(`/api/admin/supporters/${id}`, { method: 'DELETE', headers: { Origin: 'http://localhost' } })

    expect((await send({ ...person, id })).status).toBe(200)
    const list = (await (await call('/api/supporters')).json()) as ListBody
    expect(list.items).toHaveLength(1)
  })
})

describe('who may change the directory', () => {
  it('refuses a request from another site', async () => {
    expect((await send(person, 'PUT', 'https://evil.example')).status).toBe(403)
  })

  it('refuses every request when no admin is listed', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const res = await call('/api/admin/supporters', {
        method,
        headers: { 'content-type': 'application/json', Origin: 'http://localhost' },
        body: method === 'PUT' ? JSON.stringify(person) : undefined,
      })
      expect(res.status).toBe(403)
    }
    const publicList = (await (await call('/api/supporters')).json()) as ListBody
    expect(publicList.items).toEqual([])
  })

  it('still answers the public list with no admin listed', async () => {
    env = { ...env, ADMIN_EMAILS: '' } as Env
    expect((await call('/api/supporters')).status).toBe(200)
  })
})
