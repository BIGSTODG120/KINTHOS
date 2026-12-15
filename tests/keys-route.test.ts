// The member key routes, against real Hono routes and real SQL in an in-memory
// SQLite database with the same small D1 API as the other route tests. The
// provider check is stubbed, so no network is used and no real key is needed.
import { Database } from 'bun:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { encryptKey, keyContext } from '../src/worker/keys'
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

const SECRET = 'test-secret-that-is-at-least-32-chars-long'
const PLAIN = 'sk-test-1234567890abcdef'
let env: Env

beforeEach(async () => {
  env = { DB: makeD1(), ADMIN_EMAILS: 'dev-user', KEY_ENCRYPTION_SECRET: SECRET } as unknown as Env
  await ensureSchema(env.DB)
})

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init), env, {} as ExecutionContext)

const send = (path: string, body: unknown, method: string, origin = 'http://localhost') =>
  call(path, { method, headers: { 'content-type': 'application/json', Origin: origin }, body: JSON.stringify(body) })

describe('saving a key from the app', () => {
  it('refuses to store when the server has no encryption secret', async () => {
    env = { DB: env.DB, ADMIN_EMAILS: 'dev-user' } as unknown as Env
    const res = await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT')
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: string }).error).toBe('secret_missing')
    const rows = await env.DB.prepare(`SELECT COUNT(*) AS n FROM member_keys`).first<{ n: number }>()
    expect(Number(rows?.n ?? 0)).toBe(0)
  })

  it('refuses an unknown provider, a bad key shape and a cross-origin save before any network call', async () => {
    let called = 0
    globalThis.fetch = (async () => {
      called += 1
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    expect((await send('/api/keys', { provider: 'https://evil.test', apiKey: PLAIN }, 'PUT')).status).toBe(400)
    expect((await send('/api/keys', { provider: 'openai', apiKey: 'short' }, 'PUT')).status).toBe(400)
    expect((await send('/api/keys', { provider: 'openai', apiKey: 'sk-test with space 1234' }, 'PUT')).status).toBe(400)
    expect((await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT', 'https://evil.example')).status).toBe(403)
    expect(called).toBe(0)
  })

  it('stores only ciphertext and last4, and never returns the key to the browser', async () => {
    let asked = ''
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      asked = String(input)
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }) as typeof fetch

    const res = await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT')
    expect(res.status).toBe(200)
    expect(asked).toBe('https://api.openai.com/v1/models')
    const text = await res.text()
    expect(text).not.toContain(PLAIN)
    expect(text).not.toContain('sk-test')
    const body = JSON.parse(text) as { key: { provider: string; last4: string } | null }
    expect(body.key?.provider).toBe('openai')
    expect(body.key?.last4).toBe('cdef')

    const row = await env.DB.prepare(`SELECT provider, base_url, iv, ciphertext, last4 FROM member_keys WHERE owner_sub = 'dev-user'`).first<{
      provider: string
      base_url: string
      iv: string
      ciphertext: string
      last4: string
    }>()
    expect(row?.base_url).toBe('https://api.openai.com/v1')
    expect(row?.last4).toBe('cdef')
    expect(row?.iv).not.toContain(PLAIN)
    expect(row?.ciphertext).not.toContain(PLAIN)
    expect(row?.ciphertext).not.toContain('sk-test')
  })

  it('refuses a provider redirect, a rejected key and a provider error, and stores nothing', async () => {
    let asked = ''
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      asked = String(input)
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })
    }) as typeof fetch
    const redirected = await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT')
    expect(redirected.status).toBe(400)
    expect(((await redirected.json()) as { error: string }).error).toBe('redirected')
    expect(asked).toBe('https://api.openai.com/v1/models')

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 })) as typeof fetch
    const rejected = await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT')
    expect(rejected.status).toBe(400)
    expect(((await rejected.json()) as { error: string }).error).toBe('invalid_key')

    globalThis.fetch = (async () => new Response('oops', { status: 500 })) as typeof fetch
    const broken = await send('/api/keys', { provider: 'openai', apiKey: PLAIN }, 'PUT')
    expect(broken.status).toBe(400)
    expect(((await broken.json()) as { error: string }).error).toBe('provider_error')

    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM member_keys`).first<{ n: number }>()
    expect(Number(row?.n ?? 0)).toBe(0)
  })

  it('deletes the stored member key with the account', async () => {
    const { iv, ciphertext } = await encryptKey(SECRET, PLAIN, keyContext('dev-user', 'groq'))
    await env.DB.prepare(`INSERT INTO member_keys (owner_sub, provider, base_url, iv, ciphertext, last4, created_at) VALUES ('dev-user', 'groq', 'https://api.groq.com/openai/v1', ?, ?, 'cdef', ?)`)
      .bind(iv, ciphertext, Date.now())
      .run()

    const res = await call('/api/account', { method: 'DELETE', headers: { Origin: 'http://localhost' } })
    expect(res.status).toBe(200)
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM member_keys`).first<{ n: number }>()
    expect(Number(row?.n ?? 0)).toBe(0)
  })

  it('shows only the last4 on status, and removing the key deletes the row', async () => {
    const { iv, ciphertext } = await encryptKey(SECRET, PLAIN, keyContext('dev-user', 'groq'))
    await env.DB.prepare(`INSERT INTO member_keys (owner_sub, provider, base_url, iv, ciphertext, last4, created_at) VALUES ('dev-user', 'groq', 'https://api.groq.com/openai/v1', ?, ?, 'cdef', ?)`)
      .bind(iv, ciphertext, Date.now())
      .run()

    const status = await (await call('/api/keys')).text()
    expect(status).toContain('"last4":"cdef"')
    expect(status).not.toContain(PLAIN)

    const removed = await call('/api/keys', { method: 'DELETE', headers: { Origin: 'http://localhost' } })
    expect(removed.status).toBe(200)
    expect(((await removed.json()) as { key: unknown }).key).toBeNull()
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM member_keys`).first<{ n: number }>()
    expect(Number(row?.n ?? 0)).toBe(0)
  })
})
