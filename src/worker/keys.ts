// Member API keys. A member can bring an OpenAI-compatible key instead of using
// the owner's FreeBuff key. The key is encrypted with AES-GCM under
// KEY_ENCRYPTION_SECRET before it touches D1, and it is never sent back to the
// browser: only the last four characters, the provider and the date are read.
//
// The provider list is fixed. A free-form base URL would let a member point the
// Worker at any address (SSRF), so only these hosts are accepted.

import type { D1Database } from '@cloudflare/workers-types'

import { OWNER_PROVIDERS } from '../shared/config'
import type { Env } from './env'

export interface Provider {
  id: string
  name: string
  baseUrl: string
  keysUrl: string
}

export const PROVIDERS: Provider[] = [
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keysUrl: 'https://platform.openai.com/api-keys' },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keysUrl: 'https://console.groq.com/keys' },
  { id: 'together', name: 'Together', baseUrl: 'https://api.together.xyz/v1', keysUrl: 'https://api.together.xyz/settings/api-keys' },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keysUrl: 'https://openrouter.ai/keys' },
]

export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id)

const enc = new TextEncoder()
const dec = new TextDecoder()

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>
}

/** True when the server can encrypt member keys. Short secrets are refused. */
export const keysAvailable = (env: Env) => typeof env.KEY_ENCRYPTION_SECRET === 'string' && env.KEY_ENCRYPTION_SECRET.length >= 32

let cached: { secret: string; key: Promise<CryptoKey> } | undefined

function aesKey(secret: string): Promise<CryptoKey> {
  if (cached?.secret === secret) return cached.key
  const key = crypto.subtle
    .digest('SHA-256', enc.encode(`kinthos-member-key:v1:${secret}`))
    .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']))
  cached = { secret, key }
  return key
}

export async function encryptKey(secret: string, plain: string): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(plain))
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) }
}

export async function decryptKey(secret: string, iv: string, ciphertext: string): Promise<string> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, await aesKey(secret), fromBase64(ciphertext))
  return dec.decode(plain)
}

export interface MemberKeyRow {
  provider: string
  base_url: string
  iv: string
  ciphertext: string
  last4: string
  created_at: number
}

export const getMemberKey = (db: D1Database, owner: string) =>
  db.prepare(`SELECT provider, base_url, iv, ciphertext, last4, created_at FROM member_keys WHERE owner_sub = ?`).bind(owner).first<MemberKeyRow>()

export interface Credentials {
  key: string
  base: string
  member: boolean
  /** `freebuff` or `groq` for the owner key, or a member provider id. */
  provider: string
}

/**
 * The key a reply should use: the member's own encrypted key when one is
 * stored, otherwise the owner's FreeBuff key. Returns null when neither
 * exists.
 */
export async function credentialsFor(env: Env, db: D1Database, owner: string): Promise<Credentials | null> {
  const row = await getMemberKey(db, owner)
  if (row) {
    if (!keysAvailable(env)) return null
    try {
      return { key: await decryptKey(env.KEY_ENCRYPTION_SECRET!, row.iv, row.ciphertext), base: row.base_url, member: true, provider: row.provider }
    } catch (error) {
      // A wrong secret after a redeploy must not take the app down. Fall back
      // to the owner key and let the member replace theirs.
      console.error('member key could not be decrypted', error)
    }
  }
  const key = env.OWNER_AI_KEY || env.FREEBUFF_API_KEY
  if (!key) return null
  const provider = env.OWNER_AI_PROVIDER === 'groq' ? 'groq' : 'freebuff'
  const base = (provider === 'freebuff' && env.FREEBUFF_API_BASE_URL ? env.FREEBUFF_API_BASE_URL : OWNER_PROVIDERS[provider].baseUrl).replace(/\/$/, '')
  return { key, base, member: false, provider }
}
