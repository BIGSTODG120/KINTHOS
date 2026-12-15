// The peer supporter directory. Each row is a real person who agreed to be
// listed, with the credential they hold, who issued it, and the date an admin
// checked it. The public list needs no account. Only an admin can add or
// retire a person, and a retired row stays in the table as a record.

import { Hono } from 'hono'

import { STATES } from '../shared/states'
import type { Supporter } from '../shared/types'
import { privateJson } from './auth'
import { ensureSchema, id, now } from './db'
import type { AppContext } from './env'
import { isAdmin } from './reviews'

type Row = Record<string, unknown>

const toSupporter = (r: Row): Supporter => ({
  id: String(r.id),
  name: String(r.name),
  role: String(r.role),
  credential: String(r.credential),
  credentialBody: String(r.credential_body),
  region: String(r.region),
  bio: String(r.bio),
  contactKind: r.contact_kind === 'phone' ? 'phone' : 'email',
  contact: String(r.contact),
  available: String(r.available),
  reviewer: String(r.reviewer),
  reviewedOn: String(r.reviewed_on),
  retired: Boolean(r.retired),
})

const isRegion = (value: string) => value === 'US' || STATES.some((s) => s.code === value)
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
const isPhone = (value: string) => /^[0-9+()\-. ]{7,20}$/.test(value)

/** Public: listed people only, with no account needed. */
export function publicSupporters(app: Hono<AppContext>) {
  app.get('/api/supporters', async (c) => {
    const db = c.env.DB
    if (!db) return c.json({ error: 'database_missing', message: 'No database is attached yet.' }, 503)
    // This route is public, so it does not pass through requireDb.
    await ensureSchema(db)
    const rows = (await db.prepare(`SELECT * FROM supporters WHERE retired = 0 ORDER BY region, name`).all()).results.map((r) => toSupporter(r as Row))
    // A retired or corrected person must not sit in a cache.
    c.header('Cache-Control', 'no-store')
    return c.json({ items: rows })
  })
}

export const adminSupporters = new Hono<AppContext>()

adminSupporters.use('*', async (c, next) => {
  if (!isAdmin(c.env, c.get('user'), c.req.raw)) {
    return c.json({ error: 'forbidden', message: 'Only a reviewer can change the supporter directory.' }, 403)
  }
  await next()
})

adminSupporters.get('/', async (c) => {
  const rows = (await c.get('db').prepare(`SELECT * FROM supporters ORDER BY retired, region, name`).all()).results.map((r) => toSupporter(r as Row))
  return privateJson(c, { items: rows })
})

adminSupporters.put('/', async (c) => {
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim() : '')
  const name = text('name')
  const role = text('role')
  const credential = text('credential')
  const credentialBody = text('credentialBody')
  const region = text('region')
  const bio = text('bio')
  const contactKind = text('contactKind')
  const contact = text('contact')
  const available = text('available')
  const reviewer = text('reviewer')

  if (name.length < 2 || name.length > 80) return c.json({ error: 'name', message: 'Add a name, 2 to 80 characters.' }, 400)
  if (role.length < 3 || role.length > 80) return c.json({ error: 'role', message: 'Say what the person does, 3 to 80 characters.' }, 400)
  if (credential.length < 2 || credential.length > 120) return c.json({ error: 'credential', message: 'Add the credential, or the word None.' }, 400)
  if (credentialBody.length < 2 || credentialBody.length > 120) return c.json({ error: 'credentialBody', message: 'Say who issued the credential, or the word Self.' }, 400)
  if (!isRegion(region)) return c.json({ error: 'region', message: 'Choose a state or US.' }, 400)
  if (bio.length < 20 || bio.length > 600) return c.json({ error: 'bio', message: 'Write 20 to 600 characters about how this person helps.' }, 400)
  if (contactKind !== 'email' && contactKind !== 'phone') return c.json({ error: 'contactKind', message: 'Choose email or phone.' }, 400)
  if (contactKind === 'email' && !isEmail(contact)) return c.json({ error: 'contact', message: 'That email address looks wrong.' }, 400)
  if (contactKind === 'phone' && !isPhone(contact)) return c.json({ error: 'contact', message: 'That phone number looks wrong.' }, 400)
  if (available.length < 3 || available.length > 100) return c.json({ error: 'available', message: 'Say when this person is reachable, up to 100 characters.' }, 400)
  if (reviewer.length < 2 || reviewer.length > 80) return c.json({ error: 'reviewer', message: 'Add the name of the person who checked this entry.' }, 400)

  const db = c.get('db')
  const existing = typeof body.id === 'string' ? body.id : ''
  const reviewedOn = new Date().toISOString().slice(0, 10)
  if (existing) {
    // An edit re-dates the entry and puts a retired person back on the list.
    const updated = await db
      .prepare(`UPDATE supporters SET name = ?, role = ?, credential = ?, credential_body = ?, region = ?, bio = ?, contact_kind = ?, contact = ?, available = ?, reviewer = ?, reviewed_on = ?, retired = 0 WHERE id = ?`)
      .bind(name, role, credential, credentialBody, region, bio, contactKind, contact, available, reviewer, reviewedOn, existing)
      .run()
    if (!updated.meta.changes) return c.json({ error: 'not_found', message: 'That person is no longer listed.' }, 404)
    return privateJson(c, { id: existing })
  }
  const rowId = id()
  await db
    .prepare(`INSERT INTO supporters (id, name, role, credential, credential_body, region, bio, contact_kind, contact, available, reviewer, reviewed_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(rowId, name, role, credential, credentialBody, region, bio, contactKind, contact, available, reviewer, reviewedOn, now())
    .run()
  return privateJson(c, { id: rowId })
})

adminSupporters.delete('/:id', async (c) => {
  const result = await c.get('db').prepare(`UPDATE supporters SET retired = 1 WHERE id = ?`).bind(c.req.param('id')).run()
  if (!result.meta.changes) return c.json({ error: 'not_found', message: 'That person is no longer listed.' }, 404)
  return privateJson(c, { ok: true })
})
