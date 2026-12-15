import type { FreebuffUser } from '@freebuff/auth'

import type { D1Database } from '@cloudflare/workers-types'

export interface Env {
  ASSETS: Fetcher
  // Bound to the D1 database. Optional so the app can explain what is missing
  // instead of crashing.
  DB?: D1Database
  // The Freebuff API key (fb_live_…). Locally from `.env`; on your host from
  // its secret store. It is read here and nowhere else, and never leaves the
  // Worker. The API is OpenAI-compatible, but the key and the credits are
  // Freebuff's.
  FREEBUFF_API_KEY?: string
  // Optional override of the API origin; defaults to the Freebuff API.
  FREEBUFF_API_BASE_URL?: string
  // The owner's key when it does not come from FreeBuff. `groq` uses Groq's
  // free tier, which needs no credit card. Unset means `freebuff`.
  OWNER_AI_PROVIDER?: string
  // The key for OWNER_AI_PROVIDER. Takes priority over FREEBUFF_API_KEY.
  OWNER_AI_KEY?: string
  // Encrypts member API keys at rest. 32 characters or more. Without it the
  // app refuses to store a member key and keeps using the FreeBuff key.
  KEY_ENCRYPTION_SECRET?: string
  // Comma-separated emails allowed to change the resource ledger. Locally the
  // word dev-user also works.
  ADMIN_EMAILS?: string
  // Set on your host to enable Sign in with Freebuff there.
  FREEBUFF_CLIENT_ID?: string
  FREEBUFF_ISSUER?: string
  APP_ORIGIN?: string
}

export type Variables = {
  user: FreebuffUser
  db: D1Database
}

export type AppContext = { Bindings: Env; Variables: Variables }
