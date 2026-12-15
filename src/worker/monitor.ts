// Basic monitoring: one JSON line per server error, and a status page for a
// moderator. Counters live in this worker instance only, so they reset when it
// restarts. This is not uptime monitoring and it stores nothing.

import { Hono } from 'hono'

import type { MonitorStatus } from '../shared/types'
import { aiConfigured, ownerProvider } from './ai'
import { authMode, privateJson } from './auth'
import { now } from './db'
import type { AppContext } from './env'
import { isAdmin } from './reviews'

const startedAt = now()
let errors = 0
let lastErrorAt: number | null = null
let lastErrorPath: string | null = null

/** Records one server error. The line carries no key, no message body and no user id. */
export function noteError(error: unknown, path: string): void {
  errors += 1
  lastErrorAt = now()
  lastErrorPath = path
  const message = error instanceof Error ? error.message : String(error)
  console.error(JSON.stringify({ level: 'error', at: new Date(lastErrorAt).toISOString(), path, message: message.slice(0, 300) }))
}

export const monitorSnapshot = () => ({ startedAt, errors, lastErrorAt, lastErrorPath })

async function countOf(db: D1Database, table: string): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>()
  return Number(row?.n ?? 0)
}

export const adminMonitor = new Hono<AppContext>()

adminMonitor.get('/', async (c) => {
  if (!isAdmin(c.env, c.get('user'), c.req.raw)) return c.json({ error: 'forbidden', message: 'Moderators only.' }, 403)
  const db = c.get('db')
  const tables = ['conversations', 'messages', 'rooms', 'room_messages', 'moderation_reports', 'resource_reports', 'supporters', 'resource_reviews'] as const
  const values = await Promise.all(tables.map((table) => countOf(db, table)))
  const [conversations, messages, rooms, roomMessages, moderationReports, resourceReports, supporters, resources] = values
  const snap = monitorSnapshot()
  const status: MonitorStatus = {
    ok: true,
    startedAt: snap.startedAt,
    errors: snap.errors,
    lastErrorAt: snap.lastErrorAt,
    lastErrorPath: snap.lastErrorPath,
    database: 'ok',
    ai: aiConfigured(c.env),
    aiProvider: ownerProvider(c.env),
    auth: authMode(c.env, c.req.raw),
    counts: { conversations, messages, rooms, roomMessages, moderationReports, resourceReports, supporters, resources },
  }
  return privateJson(c, status)
})
