// /api/keys: store, read status of, and remove a member's own OpenAI-compatible
// API key. The key is checked against the provider before it is stored, then
// encrypted. Only the last four characters ever go back to the browser.

import { Hono, type Context } from 'hono'

import type { KeyStatus } from '../../shared/types'
import { privateJson } from '../auth'
import { getMemberKey, keysAvailable, encryptKey, PROVIDERS, providerById } from '../keys'
import { now } from '../db'
import type { AppContext } from '../env'

export const keys = new Hono<AppContext>()

const statusOf = async (c: Context<AppContext>): Promise<KeyStatus> => {
  const available = keysAvailable(c.env)
  const row = await getMemberKey(c.get('db'), c.get('user').sub)
  return {
    available,
    providers: PROVIDERS.map(({ id, name, keysUrl }) => ({ id, name, keysUrl })),
    key: row ? { provider: row.provider, last4: row.last4, createdAt: row.created_at } : null,
  }
}

keys.get('/', async (c) => privateJson(c, await statusOf(c)))

keys.put('/', async (c) => {
  if (!keysAvailable(c.env)) {
    return c.json({ error: 'secret_missing', message: 'The server has no KEY_ENCRYPTION_SECRET, so a key cannot be stored yet.' }, 503)
  }
  const body = (await c.req.json<{ provider?: unknown; apiKey?: unknown }>().catch(() => ({}))) as { provider?: unknown; apiKey?: unknown }
  const provider = typeof body.provider === 'string' ? providerById(body.provider) : undefined
  if (!provider) return c.json({ error: 'provider', message: 'Choose a provider.' }, 400)
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
  if (apiKey.length < 16 || apiKey.length > 300 || /\s/.test(apiKey)) {
    return c.json({ error: 'key', message: 'That does not look like an API key.' }, 400)
  }

  // Prove the key works before storing it, so a typo fails here and not in the
  // middle of someone's hard conversation.
  let check: Response
  try {
    check = await fetch(`${provider.baseUrl}/models`, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return c.json({ error: 'unreachable', message: `Could not reach ${provider.name}. Try again.` }, 400)
  }
  if (check.status === 401 || check.status === 403) {
    return c.json({ error: 'invalid_key', message: `${provider.name} rejected this key.` }, 400)
  }
  if (!check.ok) {
    return c.json({ error: 'provider_error', message: `${provider.name} answered with ${check.status}. Try again later.` }, 400)
  }

  const { iv, ciphertext } = await encryptKey(c.env.KEY_ENCRYPTION_SECRET!, apiKey)
  const db = c.get('db')
  const owner = c.get('user').sub
  await db
    .prepare(`INSERT INTO member_keys (owner_sub, provider, base_url, iv, ciphertext, last4, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(owner_sub) DO UPDATE SET provider = excluded.provider, base_url = excluded.base_url, iv = excluded.iv, ciphertext = excluded.ciphertext, last4 = excluded.last4, created_at = excluded.created_at`)
    .bind(owner, provider.id, provider.baseUrl, iv, ciphertext, apiKey.slice(-4), now())
    .run()
  return privateJson(c, await statusOf(c))
})

keys.delete('/', async (c) => {
  await c.get('db').prepare(`DELETE FROM member_keys WHERE owner_sub = ?`).bind(c.get('user').sub).run()
  return privateJson(c, await statusOf(c))
})
