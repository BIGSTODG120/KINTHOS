// Captures real screenshots of the running app for README.md. Run the dev
// server with an owner AI key in .env first, then:
//
//   bun scripts/docs-screenshots.mjs
//
// It writes JPEG files to docs/screenshots. It sets a local display name,
// sends one real chat message, then deletes the local development account
// data so the ledger and rooms are left alone. No key is printed or saved.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright-core'

const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:5173').replace(/\/+$/, '')
if (!/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(BASE)) {
  throw new Error('Run this script only against a local dev server. It clears local member data.')
}
const OUT = fileURLToPath(new URL('../docs/screenshots', import.meta.url))
mkdirSync(OUT, { recursive: true })

const browsers = [
  process.env.CHROME_PATH,
  join(process.env.PROGRAMFILES ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
  join(process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
].filter(Boolean)

async function api(path, init = {}) {
  const response = await fetch(`${BASE}/api${path}`, {
    ...init,
    headers: { origin: BASE, accept: 'application/json', ...(init.json ? { 'content-type': 'application/json' } : {}) },
    body: init.json ? JSON.stringify(init.json) : undefined,
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}

const browser = await chromium.launch({ executablePath: browsers.find(Boolean), headless: true })
try {
  const health = await api('/health')
  if (!health.body?.ai || health.body?.database !== 'ok') {
    throw new Error(`The dev server is not ready: ${JSON.stringify(health.body)}`)
  }

  // Start from a clean local member, then set the display name the UI shows.
  await api('/account', { method: 'DELETE' })
  const named = await api('/me/name', { method: 'PATCH', json: { name: 'Sam' } })
  if (named.status !== 200) throw new Error(`Could not set the local display name: ${JSON.stringify(named.body)}`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const shot = (name) => page.screenshot({ path: join(OUT, name), type: 'jpeg', quality: 84 })

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    const hero = document.querySelector('main section')
    const travel = hero ? hero.getBoundingClientRect().height - window.innerHeight : 0
    window.scrollTo(0, Math.max(0, (hero?.offsetTop ?? 0) + travel * 0.95))
  })
  await page.waitForTimeout(1400)
  await shot('landing.jpg')

  await page.goto(`${BASE}/resources`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await shot('resources.jpg')

  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
  await page.fill('textarea[aria-label="Message"]', 'I am worn out from caring for my dad. What is one small step I can take today?')
  await page.keyboard.press('Enter')
  await page.waitForFunction(
    () => document.querySelectorAll('.prose-chat').length > 0 && !document.querySelector('button[aria-label="Stop"]'),
    null,
    { timeout: 90_000 },
  )
  await page.waitForTimeout(500)
  await shot('chat.jpg')

  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    const heading = Array.from(document.querySelectorAll('h2')).find((el) => el.textContent?.includes('Your API key'))
    const scroller = document.querySelector('div.scrollbar-thin')
    if (heading && scroller) {
      scroller.scrollTop = heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 24
    }
  })
  await page.waitForTimeout(400)
  await shot('settings.jpg')

  await context.close()
  console.log(`Wrote landing.jpg, resources.jpg, chat.jpg and settings.jpg to ${OUT}`)
} finally {
  await browser.close()
  // Remove the demo chat, display name and local member rows.
  await api('/account', { method: 'DELETE' })
}
