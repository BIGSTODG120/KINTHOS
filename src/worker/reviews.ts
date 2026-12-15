// The resource ledger: every published state or national entry carries a
// reviewer and the date it was checked. Rows are never edited silently in
// public: an admin changes a row through /api/admin/reviews and the date and
// reviewer move with it.
//
// The table starts empty. On the first public read it is seeded with the four
// national entries that live in the bundle, so the public list and the ledger
// do not drift apart.

import { Hono } from 'hono'

import { NATIONAL_RESOURCES, REVIEWED_ON, type Resource } from '../shared/resources'
import { STATES } from '../shared/states'
import { appOrigin, authMode, privateJson } from './auth'
import { isSameOriginRequest } from '@freebuff/auth'
import { ensureSchema, id, now } from './db'
import type { AppContext, Env } from './env'

type Row = Record<string, unknown>

const toResource = (r: Row): Resource & { scope: string; reviewer: string } => ({
  id: String(r.id),
  name: String(r.name),
  what: String(r.what),
  url: String(r.url),
  phone: (r.phone as string | null) ?? undefined,
  text: (r.text as string | null) ?? undefined,
  hours: String(r.hours),
  reviewed: String(r.reviewed_on),
  scope: String(r.scope),
  reviewer: String(r.reviewer),
})

const isScope = (value: string) => value === 'US' || STATES.some((s) => s.code === value)

/** ADMIN_EMAILS is a comma-separated list. In development the local user's sub may be listed. */
export function isAdmin(env: Env, user: { sub: string; email?: string }, request: Request): boolean {
  const listed = (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  if (!listed.length) return false
  const email = user.email?.toLowerCase()
  if (email && listed.includes(email)) return true
  // Only the loopback development user can pass by sub, so a deployed app
  // cannot be entered by guessing a name.
  return authMode(env, request) === 'development' && user.sub === 'dev-user' && listed.includes('dev-user')
}

async function seed(db: D1Database): Promise<void> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM resource_reviews`).first<{ n: number }>()
  if (Number(row?.n ?? 0) > 0) return
  await db.batch(
    NATIONAL_RESOURCES.map((r) =>
      db
        .prepare(`INSERT OR IGNORE INTO resource_reviews (id, scope, name, what, url, phone, text, hours, reviewer, reviewed_on, created_at) VALUES (?, 'US', ?, ?, ?, ?, ?, ?, 'KINTHOS', ?, ?)`)
        .bind(`national-${r.id}`, r.name, r.what, r.url, r.phone ?? null, r.text ?? null, r.hours, r.reviewed, now()),
    ),
  )
}

/** Public: published entries only, grouped for the resources page. No sign in. */
export function publicResources(app: Hono<AppContext>) {
  app.get('/api/resources', async (c) => {
    const db = c.env.DB
    if (!db) return c.json({ error: 'database_missing', message: 'No database is attached yet.' }, 503)
    // This route is public, so it does not pass through requireDb.
    await ensureSchema(db)
    await seed(db)
    const rows = (await db.prepare(`SELECT * FROM resource_reviews WHERE retired = 0 ORDER BY scope, name`).all()).results.map((r) => toResource(r as Row))
    const national = rows.filter((r) => r.scope === 'US')
    const states: Record<string, Resource[]> = {}
    for (const row of rows) {
      if (row.scope === 'US') continue
      ;(states[row.scope] ??= []).push(row)
    }
    // A removed or corrected crisis number must not sit in a cache. The list is
    // small, so always answer from the database.
    c.header('Cache-Control', 'no-store')
    return c.json({ national, states, lastReview: rows.reduce((latest, r) => (r.reviewed > latest ? r.reviewed : latest), REVIEWED_ON) })
  })

  // Anyone can report a wrong number. The report is stored for a reviewer and
  // never changes the entry, so a bad actor cannot edit public help.
  app.post('/api/resources/report', async (c) => {
    const db = c.env.DB
    if (!db) return c.json({ error: 'database_missing' }, 503)
    const origin = appOrigin(c.env, c.req.raw)
    if (!origin || !isSameOriginRequest(c.req.raw, origin)) {
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    }
    const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
    const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')
    const resourceId = text('id')
    const reason = text('reason')
    const details = text('details').slice(0, 300)

    if (!REASONS.includes(reason)) return c.json({ error: 'reason', message: 'Choose what is wrong.' }, 400)
    if (reason === 'other' && details.length < 5) return c.json({ error: 'details', message: 'Say what is wrong in a few words.' }, 400)
    if (!resourceId) return c.json({ error: 'id', message: 'Pick a resource.' }, 400)

    await ensureSchema(db)
    const target = await db.prepare(`SELECT id FROM resource_reviews WHERE id = ? AND retired = 0`).bind(resourceId).first()
    if (!target) return c.json({ error: 'not_found', message: 'That resource is no longer listed.' }, 404)

    const dayAgo = now() - 86_400_000
    const same = await db
      .prepare(`SELECT COUNT(*) AS n FROM resource_reports WHERE resource_id = ? AND reason = ? AND details = ? AND created_at > ?`)
      .bind(resourceId, reason, details, dayAgo)
      .first<{ n: number }>()
    if (Number(same?.n ?? 0) > 0) return c.json({ ok: true, duplicate: true })

    // Five reports a day from one address. Only a one-way hash is stored, so
    // the queue holds no raw IP address.
    const hash = await ipHash(clientIp(c.req.raw))
    const fromOne = await db
      .prepare(`SELECT COUNT(*) AS n FROM resource_reports WHERE ip_hash = ? AND created_at > ?`)
      .bind(hash, dayAgo)
      .first<{ n: number }>()
    if (Number(fromOne?.n ?? 0) >= 5) {
      return c.json({ error: 'too_many', message: 'You have sent 5 reports today. Try again tomorrow.' }, 429)
    }

    // One cap for the whole app, so a script cannot fill the queue by walking
    // from entry to entry.
    const cap = await db.prepare(`SELECT COUNT(*) AS n FROM resource_reports WHERE created_at > ?`).bind(dayAgo).first<{ n: number }>()
    if (Number(cap?.n ?? 0) >= 20) return c.json({ error: 'too_many', message: 'The report queue is full for today. A reviewer will see what arrived.' }, 429)

    await db
      .prepare(`INSERT INTO resource_reports (id, resource_id, reason, details, created_at, ip_hash) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id(), resourceId, reason, details, now(), hash)
      .run()
    return c.json({ ok: true }, 201)
  })
}

export const REASONS = ['wrong_number', 'wrong_hours', 'page_moved', 'closed', 'other']

/** The sender's address, from the proxy headers, or the local dev server. */
const clientIp = (request: Request): string => {
  const direct = request.headers.get('cf-connecting-ip')?.trim()
  if (direct) return direct
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || 'local'
}

/** A SHA-256 hash of the address with a fixed prefix. The address itself is never stored. */
async function ipHash(ip: string): Promise<string> {
  const bytes = new TextEncoder().encode(`kinthos-resource-report:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const adminReviews = new Hono<AppContext>()

adminReviews.use('*', async (c, next) => {
  if (!isAdmin(c.env, c.get('user'), c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'Only a reviewer can change the ledger.' }, 403)
  }
  await next()
})

adminReviews.get('/', async (c) => {
  const rows = (await c.get('db').prepare(`SELECT * FROM resource_reviews ORDER BY scope, name`).all()).results.map((r) => ({ ...toResource(r as Row), retired: Boolean((r as Row).retired) }))
  return privateJson(c, { items: rows })
})

adminReviews.put('/', async (c) => {
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')
  const scope = text('scope')
  const name = text('name')
  const what = text('what')
  const url = text('url')
  const hours = text('hours')
  const reviewer = text('reviewer')
  const phone = text('phone')
  const sms = text('text')

  if (!isScope(scope)) return c.json({ error: 'scope', message: 'Choose a state or US.' }, 400)
  if (name.length < 2 || name.length > 120) return c.json({ error: 'name', message: 'Add a name, up to 120 characters.' }, 400)
  if (what.length < 10 || what.length > 600) return c.json({ error: 'what', message: 'Say what the service does in 10 to 600 characters.' }, 400)
  if (!/^https:\/\/\S+$/.test(url)) return c.json({ error: 'url', message: 'The official site must start with https://.' }, 400)
  if (hours.length < 3) return c.json({ error: 'hours', message: 'Add the hours you saw on the official page.' }, 400)
  if (reviewer.length < 2) return c.json({ error: 'reviewer', message: 'Add the name of the person who checked this.' }, 400)
  if (phone && !/^[0-9+()\-. ]{3,20}$/.test(phone)) return c.json({ error: 'phone', message: 'That phone number looks wrong.' }, 400)
  if (sms && !/^[0-9]{3,10}$/.test(sms)) return c.json({ error: 'text', message: 'A text number is digits only, for example 838255.' }, 400)

  const db = c.get('db')
  const existing = typeof body.id === 'string' ? body.id : ''
  const reviewedOn = new Date().toISOString().slice(0, 10)
  if (existing) {
    const before = await db.prepare(`SELECT * FROM resource_reviews WHERE id = ?`).bind(existing).first<Row>()
    if (before) {
      await db
        .prepare(`INSERT INTO resource_review_history (id, resource_id, name, url, reviewer, reviewed_on, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(id(), existing, before.name, before.url, before.reviewer, before.reviewed_on, now())
        .run()
    }
    const updated = await db
      .prepare(`UPDATE resource_reviews SET scope = ?, name = ?, what = ?, url = ?, phone = ?, text = ?, hours = ?, reviewer = ?, reviewed_on = ? WHERE id = ?`)
      .bind(scope, name, what, url, phone || null, sms || null, hours, reviewer, reviewedOn, existing)
      .run()
    if (!updated.meta.changes) return c.json({ error: 'not_found', message: 'That entry no longer exists.' }, 404)
    return privateJson(c, { id: existing })
  }
  const rowId = id()
  await db
    .prepare(`INSERT INTO resource_reviews (id, scope, name, what, url, phone, text, hours, reviewer, reviewed_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(rowId, scope, name, what, url, phone || null, sms || null, hours, reviewer, reviewedOn, now())
    .run()
  return privateJson(c, { id: rowId })
})

adminReviews.get('/reports', async (c) => {
  const rows = await c
    .get('db')
    .prepare(
      `SELECT r.id, r.resource_id, r.reason, r.details, r.status, r.created_at, v.name AS resource_name
       FROM resource_reports r LEFT JOIN resource_reviews v ON v.id = r.resource_id
       WHERE r.status = 'open' ORDER BY r.created_at DESC LIMIT 100`,
    )
    .all()
  return privateJson(c, { items: rows.results })
})

adminReviews.patch('/reports/:id', async (c) => {
  const result = await c.get('db').prepare(`UPDATE resource_reports SET status = 'closed' WHERE id = ?`).bind(c.req.param('id')).run()
  if (!result.meta.changes) return c.json({ error: 'not_found' }, 404)
  return privateJson(c, { ok: true })
})

adminReviews.get('/:id/history', async (c) => {
  const rows = await c
    .get('db')
    .prepare(`SELECT id, name, url, reviewer, reviewed_on, changed_at FROM resource_review_history WHERE resource_id = ? ORDER BY changed_at DESC LIMIT 5`)
    .bind(c.req.param('id'))
    .all()
  return privateJson(c, { items: rows.results })
})

adminReviews.delete('/:id', async (c) => {
  const result = await c.get('db').prepare(`UPDATE resource_reviews SET retired = 1 WHERE id = ?`).bind(c.req.param('id')).run()
  if (!result.meta.changes) return c.json({ error: 'not_found', message: 'That entry no longer exists.' }, 404)
  return privateJson(c, { ok: true })
})
