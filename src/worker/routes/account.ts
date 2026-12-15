import { Hono } from 'hono'

import { DAILY_MESSAGE_LIMIT, modelsFor } from '../../shared/config'
import type { Me, ModelInfo } from '../../shared/types'
import { aiConfigured, availableModels, ownerProvider } from '../ai'
import { credentialsModels, providerLabel } from '../models'
import { credentialsFor, getMemberKey, keysAvailable } from '../keys'
import { isAdmin } from '../reviews'
import { authMode, privateJson } from '../auth'
import { now, repliesToday, utcDay } from '../db'
import type { AppContext } from '../env'

export const account = new Hono<AppContext>()

/** The member's stored display name, or the sign-in name when none is set. */
const effectiveName = (stored: unknown, signInName?: string): string | undefined => {
  const chosen = typeof stored === 'string' ? stored.trim() : ''
  if (chosen) return chosen
  const fallback = signInName?.trim()
  return fallback || undefined
}

account.get('/me', async (c) => {
  const user = c.get('user')
  const db = c.get('db')
  const mode = authMode(c.env, c.req.raw)
  const known = await db.prepare(`SELECT display_name FROM users WHERE owner_sub = ?`).bind(user.sub).first<{ display_name: string | null }>()
  // No sample conversation: every account, including the local development
  // one, starts with an empty history. Nothing in this app should show a
  // conversation the member did not write.
  if (!known) await db.prepare(`INSERT INTO users (owner_sub, created_at) VALUES (?, ?)`).bind(user.sub, now()).run()
  const body: Me = {
    user: { sub: user.sub, name: effectiveName(known?.display_name, user.name), signInName: user.name, email: user.email, picture: user.picture },
    capabilities: {
      ai: aiConfigured(c.env),
      memberKey: Boolean(await getMemberKey(db, user.sub)),
      keys: keysAvailable(c.env) ? 'ok' : 'secret_missing',
      admin: isAdmin(c.env, user, c.req.raw),
      database: true,
      auth: mode === 'freebuff' ? 'freebuff' : 'development',
      aiProvider: ownerProvider(c.env),
    },
    usage: { used: await repliesToday(db, user.sub), limit: DAILY_MESSAGE_LIMIT, resetsAt: utcDay().end },
  }
  return privateJson(c, body)
})

// The name shown in group rooms and on rooms the member opens. It changes
// only this app's display name, never the sign-in account. An empty name
// clears the choice and goes back to the sign-in name.
const STAFF_WORDS = /\b(?:kinthos|moderator|mod|admin|administrator|staff|official)\b/i

account.patch('/me/name', async (c) => {
  const body = (await c.req.json<Record<string, unknown>>().catch(() => ({}))) as Record<string, unknown>
  if (typeof body.name !== 'string') {
    return c.json({ error: 'name', message: 'Pick a display name of 2 to 40 characters.' }, 400)
  }
  // Line breaks, control characters and invisible format characters (bidi
  // overrides, zero-width spaces) are refused, not collapsed.
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(body.name) || /\p{Cf}/u.test(body.name)) {
    return c.json({ error: 'name', message: 'Use a display name on one line with no invisible or control characters.' }, 400)
  }
  // Compatibility forms are folded first, so a lookalike of a staff word does
  // not slip past the check below.
  const name = body.name.normalize('NFKC').trim().replace(/\s+/g, ' ')
  const db = c.get('db')
  const owner = c.get('user').sub
  await db.prepare(`INSERT OR IGNORE INTO users (owner_sub, created_at) VALUES (?, ?)`).bind(owner, now()).run()
  if (!name) {
    await db.prepare(`UPDATE users SET display_name = NULL WHERE owner_sub = ?`).bind(owner).run()
    return privateJson(c, { name: effectiveName(null, c.get('user').name) ?? null })
  }
  if (name.length < 2 || name.length > 40) {
    return c.json({ error: 'name', message: 'Pick a display name of 2 to 40 characters.' }, 400)
  }
  if (!/[\p{L}\p{N}]/u.test(name)) {
    return c.json({ error: 'name', message: 'Use at least one letter or number in the display name.' }, 400)
  }
  if (STAFF_WORDS.test(name)) {
    return c.json({ error: 'name', message: 'Do not use KINTHOS, admin, moderator or staff in a display name.' }, 400)
  }
  await db.prepare(`UPDATE users SET display_name = ? WHERE owner_sub = ?`).bind(name, owner).run()
  return privateJson(c, { name })
})

account.get('/models', async (c) => {
  // The picker offers the models of the provider the next reply will use.
  // With a member key that is the provider's own list, not FreeBuff's ids.
  const creds = await credentialsFor(c.env, c.get('db'), c.get('user').sub)
  if (!creds) {
    const items: ModelInfo[] = modelsFor(ownerProvider(c.env)).map((model) => ({ ...model, available: true }))
    return privateJson(c, { items })
  }
  const list = await credentialsModels(creds)
  if (!list) {
    return privateJson(c, {
      items: [],
      error: `Could not read the model list from ${providerLabel(creds)}. Check the key in Settings, or try again.`,
    })
  }
  const offered = !creds.member && creds.provider === 'freebuff' && aiConfigured(c.env) ? await availableModels(c.env) : null
  const items: ModelInfo[] = list.map((model) => ({
    id: model.id,
    name: model.name,
    description: model.description,
    available: offered ? offered.has(model.id) : true,
  }))
  return privateJson(c, { items })
})

// The member's own data as one JSON file. Chats are newest first and the
// messages inside each chat are oldest first. Rooms the member opened and
// room messages the member wrote are included. Reports are not here: the
// moderation_reports and resource_reports tables have no column for the
// reporter's account id, so the database cannot say which member filed one.
// No API key, ciphertext, IV or key last4 ever leaves this route.
account.get('/account/export', async (c) => {
  const user = c.get('user')
  const db = c.get('db')

  const [profile, conversations, messages, rooms, roomMessages] = await Promise.all([
    db.prepare(`SELECT display_name FROM users WHERE owner_sub = ?`).bind(user.sub).first<{ display_name: string | null }>(),
    db
      .prepare(`SELECT id, title, model, created_at, updated_at FROM conversations WHERE owner_sub = ? ORDER BY updated_at DESC`)
      .bind(user.sub)
      .all(),
    db
      .prepare(`SELECT id, conversation_id, role, content, model, interrupted, created_at FROM messages WHERE owner_sub = ? ORDER BY created_at ASC, rowid ASC`)
      .bind(user.sub)
      .all(),
    db
      .prepare(`SELECT id, name, topic, created_at, closed FROM rooms WHERE created_by = ? ORDER BY created_at ASC`)
      .bind(user.sub)
      .all(),
    db
      .prepare(
        `SELECT m.id, m.room_id, r.name AS room_name, m.body, m.created_at, m.hidden
         FROM room_messages m LEFT JOIN rooms r ON r.id = m.room_id
         WHERE m.author_sub = ? ORDER BY m.created_at ASC, m.rowid ASC`,
      )
      .bind(user.sub)
      .all(),
  ])

  type MessageRow = {
    id: string
    conversation_id: string
    role: string
    content: string
    model: string | null
    interrupted: number
    created_at: number
  }
  const byConversation = new Map<string, MessageRow[]>()
  for (const row of messages.results as MessageRow[]) {
    const list = byConversation.get(row.conversation_id)
    if (list) list.push(row)
    else byConversation.set(row.conversation_id, [row])
  }

  const date = new Date().toISOString().slice(0, 10)
  c.header('Content-Disposition', `attachment; filename="kinthos-export-${date}.json"`)
  return privateJson(c, {
    format: 'kinthos-export-v1',
    exportedAt: new Date().toISOString(),
    account: {
      id: user.sub,
      name: effectiveName(profile?.display_name, user.name),
      signInName: user.name,
      email: user.email,
      picture: user.picture,
    },
    usage: { used: await repliesToday(db, user.sub), limit: DAILY_MESSAGE_LIMIT, resetsAt: utcDay().end },
    conversations: conversations.results.map((row) => {
      const chat = row as Record<string, unknown>
      const id = String(chat.id)
      return {
        id,
        title: String(chat.title),
        model: String(chat.model),
        createdAt: Number(chat.created_at),
        updatedAt: Number(chat.updated_at),
        messages: (byConversation.get(id) ?? []).map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          model: m.model,
          interrupted: Boolean(m.interrupted),
          createdAt: Number(m.created_at),
        })),
      }
    }),
    rooms: rooms.results.map((row) => {
      const room = row as Record<string, unknown>
      return {
        id: String(room.id),
        name: String(room.name),
        topic: String(room.topic),
        createdAt: Number(room.created_at),
        closed: Boolean(room.closed),
      }
    }),
    roomMessages: roomMessages.results.map((row) => {
      const m = row as Record<string, unknown>
      return {
        id: String(m.id),
        roomId: String(m.room_id),
        roomName: m.room_name === null || m.room_name === undefined ? null : String(m.room_name),
        body: String(m.body),
        createdAt: Number(m.created_at),
        hidden: Boolean(m.hidden),
      }
    }),
  })
})

// Full account deletion. Everything the member wrote or stored goes. The
// resource ledger and every report stay: they are the record a reviewer and a
// moderator work from, and a report keeps its own copy of the text.
account.delete('/account', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await db.batch([
    db.prepare(`DELETE FROM messages WHERE owner_sub = ?`).bind(owner),
    db.prepare(`DELETE FROM conversations WHERE owner_sub = ?`).bind(owner),
    db.prepare(`DELETE FROM member_keys WHERE owner_sub = ?`).bind(owner),
    db.prepare(`DELETE FROM room_messages WHERE author_sub = ?`).bind(owner),
    // An empty room they opened is removed. A room other people wrote in stays
    // readable, closed, with no owner left.
    db.prepare(`DELETE FROM rooms WHERE created_by = ? AND NOT EXISTS (SELECT 1 FROM room_messages m WHERE m.room_id = rooms.id)`).bind(owner),
    db.prepare(`UPDATE rooms SET closed = 1, created_by = '', created_name = 'Former member' WHERE created_by = ?`).bind(owner),
    db.prepare(`DELETE FROM users WHERE owner_sub = ?`).bind(owner),
  ])
  return privateJson(c, { ok: true, at: now() })
})

account.delete('/account/conversations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  await db.batch([
    db.prepare(`DELETE FROM messages WHERE owner_sub = ?`).bind(owner),
    db.prepare(`DELETE FROM conversations WHERE owner_sub = ?`).bind(owner),
  ])
  return privateJson(c, { ok: true })
})
