import type { MiddlewareHandler } from 'hono'

import type { Conversation, Message } from '../shared/types'
import type { AppContext } from './env'

// Schema lives with the Worker: D1 has no migration tool on Freebuff Sites, so
// tables are created on the first request of each isolate. Add new statements
// at the end; never edit existing ones in place once deployed.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    owner_sub TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    title TEXT NOT NULL,
    model TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS conversations_owner ON conversations(owner_sub, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    model TEXT,
    interrupted INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS messages_conversation ON messages(owner_sub, conversation_id, created_at)`,
  // The daily usage count: replies generated per owner per day.
  `CREATE INDEX IF NOT EXISTS messages_owner_role_created ON messages(owner_sub, role, created_at)`,
  // A member's own API key, encrypted with KEY_ENCRYPTION_SECRET. The plain
  // key is never stored and never returned to the browser.
  `CREATE TABLE IF NOT EXISTS member_keys (
    owner_sub TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    base_url TEXT NOT NULL,
    iv TEXT NOT NULL,
    ciphertext TEXT NOT NULL,
    last4 TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  // The public resource ledger: one row per reviewed entry, with the person
  // and date that checked it. Seeded from NATIONAL_RESOURCES on first read.
  `CREATE TABLE IF NOT EXISTS resource_reviews (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    name TEXT NOT NULL,
    what TEXT NOT NULL,
    url TEXT NOT NULL,
    phone TEXT,
    text TEXT,
    hours TEXT NOT NULL,
    reviewer TEXT NOT NULL,
    reviewed_on TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS resource_reviews_scope ON resource_reviews(scope, retired)`,
  // A member can report a wrong number without an account. Reports are a
  // queue for a reviewer, never a public edit.
  `CREATE TABLE IF NOT EXISTS resource_reports (
    id TEXT PRIMARY KEY,
    resource_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL,
    ip_hash TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS resource_reports_open ON resource_reports(status, created_at)`,
  // The previous value of a row, kept on every edit, so a change has a date.
  `CREATE TABLE IF NOT EXISTS resource_review_history (
    id TEXT PRIMARY KEY,
    resource_id TEXT NOT NULL,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    reviewer TEXT NOT NULL,
    reviewed_on TEXT NOT NULL,
    changed_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS resource_history_resource ON resource_review_history(resource_id, changed_at)`,
  // Group rooms: a shared room with a name and a topic. A room is closed, not
  // deleted, so its history stays readable.
  `CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    topic TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    closed INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS rooms_open ON rooms(closed, created_at)`,
  // Messages carry the author's display name so a room reads the same after an
  // account is removed. hidden = 1 means a moderator or the author took it down.
  `CREATE TABLE IF NOT EXISTS room_messages (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    author_sub TEXT NOT NULL,
    author_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS room_messages_room ON room_messages(room_id, created_at)`,
  // A flagged room message, kept with a copy of the text so a moderator sees
  // what was reported even after the message is hidden.
  `CREATE TABLE IF NOT EXISTS moderation_reports (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    author_name TEXT NOT NULL DEFAULT '',
    excerpt TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS moderation_reports_open ON moderation_reports(status, created_at)`,
  // The peer supporter directory. Only a person who agreed to be listed is
  // added, with the credential they hold and the date it was checked.
  `CREATE TABLE IF NOT EXISTS supporters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    credential TEXT NOT NULL,
    credential_body TEXT NOT NULL,
    region TEXT NOT NULL,
    bio TEXT NOT NULL,
    contact_kind TEXT NOT NULL,
    contact TEXT NOT NULL,
    available TEXT NOT NULL,
    reviewer TEXT NOT NULL,
    reviewed_on TEXT NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS supporters_region ON supporters(retired, region)`,
  // One invite code per room, made the first time the creator asks for a link.
  // A separate table, so an existing rooms table needs no ALTER.
  `CREATE TABLE IF NOT EXISTS room_invites (
    room_id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS room_invites_code ON room_invites(code)`,
]

// Columns added after a table first shipped. D1 has no migration tool, so each
// one is added only when it is missing. A second call is a no-op. Keep the
// matching index here too, because it needs the column to exist first.
const COLUMNS = [
  { table: 'resource_reports', column: 'ip_hash', sql: `ALTER TABLE resource_reports ADD COLUMN ip_hash TEXT` },
  // The name a member chooses to show in rooms, separate from the sign-in name.
  { table: 'users', column: 'display_name', sql: `ALTER TABLE users ADD COLUMN display_name TEXT` },
]
const LATE_INDEXES = [`CREATE INDEX IF NOT EXISTS resource_reports_ip ON resource_reports(ip_hash, created_at)`]

const ready = new WeakMap<D1Database, Promise<void>>()

export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(async () => {
        for (const item of COLUMNS) {
          const info = await db.prepare(`PRAGMA table_info(${item.table})`).all<{ name: string }>()
          const have = (info.results ?? []).some((row) => row.name === item.column)
          if (have) continue
          // A parallel isolate can add the same column first, so a duplicate
          // column error is not a failure.
          try {
            await db.prepare(item.sql).run()
          } catch (error) {
            if (!/duplicate column/i.test(String(error))) throw error
          }
        }
        await db.batch(LATE_INDEXES.map((sql) => db.prepare(sql)))
      })
      .then(() => undefined)
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
}

export const requireDb: MiddlewareHandler<AppContext> = async (c, next) => {
  const db = c.env.DB
  if (!db) {
    return c.json({ error: 'database_missing', message: 'No database is attached yet. Add D1 storage named DB and redeploy.' }, 503)
  }
  await ensureSchema(db)
  c.set('db', db)
  await next()
}

export const id = () => crypto.randomUUID()
export const now = () => Date.now()

type Row = Record<string, unknown>

export function mapConversation(r: Row): Conversation {
  return {
    id: r.id as string,
    title: r.title as string,
    model: r.model as string,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }
}

export function mapMessage(r: Row): Message {
  return {
    id: r.id as string,
    conversationId: r.conversation_id as string,
    role: r.role as Message['role'],
    content: r.content as string,
    model: (r.model as string | null) ?? null,
    interrupted: Boolean(r.interrupted),
    createdAt: Number(r.created_at),
  }
}

/** Midnight UTC that started the current day, and the next one. */
export function utcDay(at = now()): { start: number; end: number } {
  const start = new Date(at)
  start.setUTCHours(0, 0, 0, 0)
  return { start: start.getTime(), end: start.getTime() + 86_400_000 }
}

/**
 * Replies generated today, including ones still streaming and ones the user
 * stopped before the first token: each one spent API credits. Regenerating
 * counts; a request the API refused does not.
 */
export async function repliesToday(db: D1Database, owner: string): Promise<number> {
  const { start } = utcDay()
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM messages WHERE owner_sub = ? AND role = 'assistant' AND created_at >= ?`)
    .bind(owner, start)
    .first<{ n: number }>()
  return Number(row?.n ?? 0)
}

/** A conversation title from its first message: the first line, cut at a word. */
export function titleFrom(content: string): string {
  const line = content.trim().split(/\r?\n/)[0]?.replace(/\s+/g, ' ').trim() ?? ''
  if (line.length <= 48) return line || 'New chat'
  const cut = line.slice(0, 48)
  const space = cut.lastIndexOf(' ')
  return `${(space > 24 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, '')}…`
}
