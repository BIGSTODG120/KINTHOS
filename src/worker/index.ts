import { Hono } from 'hono'

import { aiConfigured } from './ai'
import { authMode, getAuth, requireUser } from './auth'
import { requireDb } from './db'
import type { AppContext, Env } from './env'
import { account } from './routes/account'
import { chat } from './routes/chat'
import { conversations } from './routes/conversations'
import { keys } from './routes/keys'
import { adminModeration, reportMessage } from './moderation'
import { adminMonitor, monitorSnapshot, noteError } from './monitor'
import { adminReviews, publicResources } from './reviews'
import { rooms } from './rooms'
import { adminSupporters, publicSupporters } from './supporters'

const app = new Hono<AppContext>()

// Baseline browser protections on every response. None of them stop server
// bugs, and none replace the checks in requireUser, but they close the cheap
// holes: MIME sniffing, framing, leaked referrers and unused device APIs.
// They are set after the handler so they also reach error responses.
app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  c.header('Content-Security-Policy', "frame-ancestors 'none', base-uri 'self', form-action 'self'")
  if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security', 'max-age=31536000')
})

app.get('/api/auth/status', (c) => {
  c.header('Cache-Control', 'private, no-store')
  return c.json({ mode: authMode(c.env, c.req.raw), database: Boolean(c.env.DB), ai: aiConfigured(c.env) })
})
// Public health probe. No user data and no key, only whether the app can work.
app.get('/api/health', async (c) => {
  let database: 'ok' | 'missing' | 'error' = 'missing'
  if (c.env.DB) {
    try {
      await c.env.DB.prepare('SELECT 1').first()
      database = 'ok'
    } catch {
      database = 'error'
    }
  }
  const snap = monitorSnapshot()
  c.header('Cache-Control', 'no-store')
  return c.json({ ok: database !== 'error', database, ai: aiConfigured(c.env), errors: snap.errors, lastErrorAt: snap.lastErrorAt, startedAt: snap.startedAt })
})
// Public ledger: no sign in, because a crisis number must never sit behind a
// login form.
publicResources(app)
// The peer supporter directory is public for the same reason: someone looking
// for a person should not have to make an account first.
publicSupporters(app)

const api = new Hono<AppContext>()
api.use('*', requireUser, requireDb)
api.route('/', account)
api.route('/conversations', conversations)
api.route('/keys', keys)
api.route('/admin/reviews', adminReviews)
api.route('/admin/moderation', adminModeration)
api.route('/admin/monitor', adminMonitor)
api.route('/admin/supporters', adminSupporters)
api.route('/rooms', rooms)
api.route('/reports', reportMessage)
api.route('/chat', chat)
app.route('/api', api)

app.onError((error, c) => {
  noteError(error, new URL(c.req.url).pathname)
  return c.json({ error: 'Something went wrong.' }, 500)
})
app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.env.ASSETS.fetch(c.req.raw)))

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Sign in with Freebuff owns /auth/freebuff/* and keeps sessions fresh.
    // Without a client ID the app falls back to the loopback development user.
    const auth = getAuth(env)
    const handler = (req: Request) => Promise.resolve(app.fetch(req, env, ctx))
    return auth ? auth.wrap(handler)(request) : handler(request)
  },
}
