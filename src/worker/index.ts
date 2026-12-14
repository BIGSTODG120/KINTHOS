import { Hono } from 'hono'

import { aiConfigured } from './ai'
import { authMode, getAuth, requireUser } from './auth'
import { requireDb } from './db'
import type { AppContext, Env } from './env'
import { account } from './routes/account'
import { chat } from './routes/chat'
import { conversations } from './routes/conversations'
import { keys } from './routes/keys'
import { adminReviews, publicResources } from './reviews'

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
app.get('/api/health', (c) => c.json({ ok: true }))
// Public ledger: no sign in, because a crisis number must never sit behind a
// login form.
publicResources(app)

const api = new Hono<AppContext>()
api.use('*', requireUser, requireDb)
api.route('/', account)
api.route('/conversations', conversations)
api.route('/keys', keys)
api.route('/admin/reviews', adminReviews)
api.route('/chat', chat)
app.route('/api', api)

app.onError((error, c) => {
  console.error(error)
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
