// External uptime probe. Run it from any scheduler, on a timer, outside the
// app: cron, cron-job.org, GitHub Actions schedule, or a hosting monitor.
//
//   node scripts/health-check.mjs https://your-domain
//   bun run health
//
// The URL is the first argument, else HEALTH_URL, else http://127.0.0.1:5173.
// The check passes only when /api/health answers ok: true, database: "ok" and
// ai: true. Exit 0 means healthy. Exit 1 means the check failed or the server
// did not answer in 10 seconds.
//
// Optional: set ALERT_WEBHOOK_URL to an incoming webhook that accepts a JSON
// body of { text }. On a failure the line is posted there with a 5 second
// timeout. This app has no email address and this script sends no email.
//
// Example crontab line, every five minutes:
//   */5 * * * * cd /path/to/kinthos && node scripts/health-check.mjs https://your-domain
//
// No dependency, no key read, no key printed.

const timeoutMs = 10_000
const base = (process.argv[2] || process.env.HEALTH_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '')
const healthUrl = `${base}/api/health`

let reason = ''

try {
  const response = await fetch(healthUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok) {
    reason = `HTTP ${response.status}`
  } else {
    const body = await response.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      reason = 'the answer was not JSON'
    } else {
      const problems = []
      if (body.ok !== true) problems.push('ok is not true')
      if (body.database !== 'ok') problems.push(`database is ${String(body.database)}`)
      if (body.ai !== true) problems.push('no AI key is configured')
      if (problems.length) reason = problems.join(', ')
    }
  }
} catch (error) {
  reason = error?.name === 'TimeoutError' ? `no answer in ${timeoutMs / 1000} seconds` : `the request failed: ${error?.message ?? error}`
}

if (!reason) {
  console.log(`OK    ${healthUrl} answers: database ok, AI ready.`)
  process.exit(0)
}

console.log(`FAIL  ${healthUrl} is not healthy: ${reason}`)

if (process.env.ALERT_WEBHOOK_URL) {
  try {
    const sent = await fetch(process.env.ALERT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: `KINTHOS health check failed: ${reason}` }),
      signal: AbortSignal.timeout(5_000),
    })
    console.log(sent.ok ? 'Alert sent to ALERT_WEBHOOK_URL.' : `The alert webhook answered HTTP ${sent.status}.`)
  } catch (error) {
    console.log(`The alert webhook failed: ${error?.message ?? error}`)
  }
}

process.exit(1)
