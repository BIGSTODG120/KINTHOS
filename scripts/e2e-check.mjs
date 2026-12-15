// Browser check: the real app, in Chrome, against the real server and the
// real API key. Every step prints PASS or FAIL and the script exits non-zero
// if any step fails. Screenshots go to the system temp folder, never into the
// repo.
//
// Run the dev server first:
//   bun run dev
//   bun scripts/e2e-check.mjs
//
// Environment: BASE_URL (default http://127.0.0.1:5173), CHROME_PATH.

import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const SHOTS = join(tmpdir(), 'kinthos-e2e')
mkdirSync(SHOTS, { recursive: true })

const browsers = [
  process.env.CHROME_PATH,
  join(process.env.PROGRAMFILES ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
  join(process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
].filter(Boolean)

let passed = 0
let failed = 0
const consoleErrors = []

function check(ok, name, detail = '') {
  if (ok) {
    passed += 1
    console.log(`PASS  ${name}`)
  } else {
    failed += 1
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
  return ok
}

/** The app's own API, from the same origin, as the development user. */
async function api(path, init = {}) {
  const response = await fetch(`${BASE}/api${path}`, {
    ...init,
    headers: { origin: BASE, accept: 'application/json', ...(init.json ? { 'content-type': 'application/json' } : {}) },
    body: init.json ? JSON.stringify(init.json) : undefined,
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}

const overflow = (page) =>
  page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }))

async function main() {
  const browser = await chromium.launch({ executablePath: browsers.find(Boolean), headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`console: ${message.text()}`)
  })

  // 1. Health and key. A reply cannot be tested without a key.
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json())
  check(health.ok === true, 'health: ok', JSON.stringify(health))
  check(health.database === 'ok', 'health: database ok')
  check(health.ai === true, 'health: an AI key is configured (chat needs this)')

  const before = await api('/me')
  const usedBefore = before.body?.usage?.used ?? 0

  // 2. The public front door.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  const landing = await page.evaluate(() => document.body.innerText)
  check(/No one carries it alone/i.test(landing), 'landing: headline is shown')
  check(/988/.test(landing), 'landing: 988 crisis line is on the page')
  await page.screenshot({ path: join(SHOTS, '01-landing-top.png') })

  const first = await overflow(page)
  check(first.scroll <= first.width + 1, 'landing: no horizontal overflow', `${first.scroll} > ${first.width}`)

  // Scroll must move the page itself. A hijacked wheel scrolls nothing.
  await page.mouse.wheel(0, 500)
  await page.waitForTimeout(700)
  const scrollY = await page.evaluate(() => window.scrollY)
  check(scrollY > 100, 'landing: the wheel scrolls the page (no scroll hijack)', `scrollY ${scrollY}`)

  // The copy arrives at a different point for each hero setting, so open it by
  // position. The hero starts below the header, so add its offset: 95% of its
  // scroll travel is past both reveal points (0.4 and 0.88) whatever the
  // setting in src/app/lib/hero.ts.
  await page.evaluate(() => {
    const hero = document.querySelector('main section')
    const travel = hero ? hero.getBoundingClientRect().height - window.innerHeight : 0
    window.scrollTo(0, Math.max(0, (hero?.offsetTop ?? 0) + travel * 0.95))
  })
  await page.waitForTimeout(1300)
  const cta = page.getByRole('link', { name: 'Find support' })
  check(await cta.isVisible(), 'landing: the way in is on screen after the hero opens')
  await page.screenshot({ path: join(SHOTS, '02-landing-open.png') })

  // 3. Public pages load with the shared shell and no layout break.
  for (const [path, name] of [
    ['/resources', 'resources'],
    ['/supporters', 'supporters'],
    ['/privacy', 'privacy'],
    ['/terms', 'terms'],
  ]) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
    const text = await page.evaluate(() => document.body.innerText)
    check(response?.status() === 200 && text.length > 300, `${name}: page renders`)
    const box = await overflow(page)
    check(box.scroll <= box.width + 1, `${name}: no horizontal overflow`, `${box.scroll} > ${box.width}`)
    await page.screenshot({ path: join(SHOTS, `03-${name}.png`), fullPage: false })
  }

  // 3b. A dropped or empty answer on the first load shows a way back.
  {
    const retryPage = await context.newPage()
    let failMe = true
    await retryPage.route('**/api/me', (route) =>
      failMe ? route.fulfill({ status: 200, contentType: 'application/json', body: '' }) : route.continue(),
    )
    await retryPage.goto(`${BASE}/settings`, { waitUntil: 'domcontentloaded' })
    const retryButton = retryPage.getByRole('button', { name: 'Try again' })
    const retryShown = await retryButton.waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false)
    check(retryShown, 'retry: an empty first answer shows a Try again button')
    const retryCopy = await retryPage.evaluate(() => document.body.innerText)
    check(
      /Could not load the app/i.test(retryCopy) && !/Add D1 storage named DB/.test(retryCopy),
      'retry: a failed first load is not shown as a database setup problem',
    )
    if (retryShown) {
      failMe = false
      await retryButton.click()
      const recovered = await retryPage
        .getByRole('heading', { name: 'Settings' })
        .waitFor({ state: 'visible', timeout: 15000 })
        .then(() => true)
        .catch(() => false)
      check(recovered, 'retry: Try again opens Settings when the server answers')
    }
    await retryPage.close()
  }

  // 4. The chat. One real message, one real reply, read from the page and
  //    confirmed in the database through the API.
  await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
  check(await page.locator('textarea[aria-label="Message"]').isVisible(), 'chat: composer is shown')
  const noKey = await page.getByText('Connect an AI key').isVisible().catch(() => false)
  check(!noKey, 'chat: the key is configured, so no setup card')

  // The empty chat offers a chooser. A click fills the box and sends nothing.
  // Scope to the chooser card itself. A wider div match also includes the sidebar
  // ul, whose chat options buttons come first when old chats exist.
  const chooser = page
    .getByRole('heading', { name: 'What can I help you with?' })
    .locator('xpath=..')
    .locator('ul button')
    .first()
  check(await chooser.isVisible().catch(() => false), 'chat: the support chooser is shown on an empty chat')
  if (await chooser.isVisible().catch(() => false)) {
    await chooser.click()
    const gotText = await page
      .waitForFunction(() => (document.querySelector('textarea[aria-label="Message"]')?.value.length ?? 0) > 10, null, { timeout: 5000 })
      .then(() => true)
      .catch(() => false)
    const filled = await page.inputValue('textarea[aria-label="Message"]')
    check(gotText && filled.length > 10, 'chat: a support option fills the message box', filled.slice(0, 60))
    check((await page.locator('.prose-chat').count()) === 0, 'chat: a support option sends nothing on its own')
    await page.fill('textarea[aria-label="Message"]', '')
  }

  await page.fill('textarea[aria-label="Message"]', 'Hi. In two short sentences, tell me what this app is for.')
  await page.keyboard.press('Enter')
  const reply = page.locator('.prose-chat').last()
  let replyText = ''
  try {
    await page.waitForFunction(() => document.querySelectorAll('.prose-chat').length > 0 && !document.querySelector('button[aria-label="Stop"]'), null, { timeout: 120_000 })
    replyText = (await reply.innerText()).trim()
  } catch {
    replyText = ''
  }
  check(replyText.length > 20, 'chat: a reply from the model is on screen', replyText.slice(0, 80))
  await page.screenshot({ path: join(SHOTS, '04-chat-reply.png') })

  const list = await api('/conversations')
  const conversationId = list.body?.items?.[0]?.id
  check(Boolean(conversationId), 'chat: the conversation is saved')
  if (conversationId) {
    const detail = await api(`/conversations/${conversationId}`)
    const assistant = (detail.body?.messages ?? []).filter((m) => m.role === 'assistant' && m.content.length > 20)
    check(assistant.length > 0, 'chat: the reply is stored, not only painted')
  }

  // 5. No secret reaches the page or its storage.
  const html = await page.content()
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  check(!/gsk_|fb_live_|sk-[A-Za-z0-9]{16,}/.test(html), 'secrets: no key in the page HTML')
  check(!/gsk_|fb_live_/.test(stored), 'secrets: no key in localStorage')

  // 6. Stop. A stopped reply keeps its text, and still counts toward the
  //    daily limit because the request was already paid for.
  // Wait for the new reply bubble to start, then stop it at once. The check
  // needs a new bubble and the Stopped mark, not the earlier reply already on
  // screen. A 300 word prompt gives time to press the button.
  const chatsBefore = await page.locator('.prose-chat').count()
  await page.fill('textarea[aria-label="Message"]', 'Write a 300 word guide to listening well. Use headings.')
  await page.keyboard.press('Enter')
  const stop = page.locator('button[aria-label="Stop"]')
  const streaming = await page
    .waitForFunction((n) => document.querySelectorAll('.prose-chat').length > n, chatsBefore, { timeout: 20_000 })
    .then(() => true)
    .catch(() => false)
  check(streaming, 'chat: a new reply starts streaming')
  const stopShown = streaming && (await stop.isVisible().catch(() => false))
  check(stopShown, 'chat: the stop button appears while a reply streams')
  if (stopShown) {
    const clicked = await stop.dispatchEvent('click', undefined, { timeout: 1500 }).then(() => true).catch(() => false)
    check(clicked, 'chat: the stop button can be pressed while a reply streams')
    if (clicked) {
      const kept = await page
        .waitForFunction(
          (n) => document.querySelectorAll('.prose-chat').length > n && document.body.innerText.includes('Stopped'),
          chatsBefore,
          { timeout: 6000 },
        )
        .then(() => true)
        .catch(() => false)
      check(kept, 'chat: the stopped reply is kept on screen and marked Stopped')
      check(!(await stop.isVisible().catch(() => false)), 'chat: the stop button goes away after stopping')
      await page.screenshot({ path: join(SHOTS, '05-chat-stopped.png') })
    }
  }

  const after = await api('/me')
  const usedAfter = after.body?.usage?.used ?? 0
  check(usedAfter >= usedBefore + 2, 'limit: the stopped reply counts toward today', `${usedBefore} → ${usedAfter}`)

  // 6b. Rooms: open a room, get an invite link, open the link, land in the room.
  await page.goto(`${BASE}/rooms`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Open a room' }).click()
  await page.getByPlaceholder('Evening check-in').fill('E2E check-in')
  await page.getByPlaceholder('A calm place to say how the day went and hear someone else.').fill('A room for the browser check. It is closed when the check ends.')
  await page.getByRole('button', { name: 'Open room' }).click()
  const opened = await page.waitForURL(/\/rooms\/[^/]+$/, { timeout: 15000 }).then(() => true).catch(() => false)
  check(opened, 'rooms: a room opens')
  if (opened) {
    await page.getByRole('button', { name: 'Invite' }).click()
    const linkInput = page.getByLabel('Invite link')
    const shown = await linkInput.waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false)
    const inviteUrl = shown ? await linkInput.inputValue() : ''
    check(/\/rooms\/join\/[A-Za-z0-9_-]{8,}$/.test(inviteUrl), 'rooms: the invite link is made', inviteUrl)
    if (shown) await page.getByRole('button', { name: 'Done' }).click()
    if (inviteUrl) {
      await page.goto(inviteUrl, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/rooms\/[^/]+$/, { timeout: 15000 }).catch(() => {})
      const joined = await page.evaluate(() => document.body.innerText)
      check(/E2E check-in/.test(joined), 'rooms: the invite link opens the room')
    }
  }

  // 7. Settings: usage, key card, export, deletion controls.
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' })
  const settings = await page.evaluate(() => document.body.innerText)
  check(/replies today/i.test(settings), 'settings: usage is shown')
  check(/Resets in \d+[mh]/.test(settings) || /Resets/i.test(settings), 'settings: the reset time is shown')
  await page.screenshot({ path: join(SHOTS, '06-settings.png') })

  // Every Settings section is on the page. Moderation only for an admin.
  const headings = (await page.locator('section h2').allInnerTexts()).map((text) => text.trim())
  for (const name of ['Account', 'Usage', 'Your API key', 'Connections', 'Data', 'Delete account']) {
    check(headings.includes(name), `settings: the ${name} section is shown`)
  }
  const meNow = await api('/me')
  if (meNow.body?.capabilities?.admin) check(headings.includes('Moderation'), 'settings: the Moderation section is shown to an admin')
  check((await page.locator('a[href="tel:988"]').count()) > 0, 'settings: a call 988 link is on the page')

  // Display name: a member sets the name rooms show, separate from sign-in.
  const nameInput = page.getByLabel('Display name')
  const nameShown = await nameInput.isVisible().catch(() => false)
  check(nameShown, 'settings: the display name field is shown')
  if (nameShown) {
    await nameInput.fill('E2E Member')
    await page.getByRole('button', { name: 'Save name' }).click()
    const saved = await page
      .waitForFunction(() => document.body.innerText.includes('E2E Member'), null, { timeout: 8000 })
      .then(() => true)
      .catch(() => false)
    check(saved, 'settings: the new display name shows after save')
    const afterName = await api('/me')
    check(afterName.body?.user?.name === 'E2E Member', 'settings: the display name is saved on the server', String(afterName.body?.user?.name))
    const resetName = page.getByRole('button', { name: 'Use sign-in name' })
    const resetShown = await resetName.isVisible().catch(() => false)
    check(resetShown, 'settings: the reset to sign-in name button is shown')
    if (resetShown) {
      await resetName.click()
      const back = await page
        .waitForFunction(() => document.body.innerText.includes('Local development user'), null, { timeout: 8000 })
        .then(() => true)
        .catch(() => false)
      const afterReset = await api('/me')
      check(back && afterReset.body?.user?.name === 'Local development user', 'settings: the display name goes back to the sign-in name')
    }
  }

  // Export: the button downloads a JSON file with the member's chats.
  let exportOk = false
  let exportDetail = 'no download'
  try {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.getByRole('button', { name: 'Export', exact: true }).click(),
    ])
    const name = download.suggestedFilename()
    const path = join(SHOTS, name)
    await download.saveAs(path)
    const body = JSON.parse(readFileSync(path, 'utf8'))
    const hasChat = (body.conversations ?? []).some((c) => (c.messages ?? []).length > 0)
    const raw = JSON.stringify(body)
    exportOk = /^kinthos-export-\d{4}-\d{2}-\d{2}\.json$/.test(name) && hasChat && !/gsk_|fb_live_|sk-[A-Za-z0-9]{20,}/.test(raw)
    exportDetail = `${name}, chats ${(body.conversations ?? []).length}`
  } catch (error) {
    exportDetail = error instanceof Error ? error.message.slice(0, 80) : String(error)
  }
  check(exportOk, 'settings: export downloads the member JSON with chats and no key', exportDetail)

  // 8. Narrow screen: the drawer opens and nothing overflows.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const small = await phone.newPage()
  await small.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
  const box = await overflow(small)
  check(box.scroll <= box.width + 1, 'mobile: no horizontal overflow', `${box.scroll} > ${box.width}`)
  await small.getByRole('button', { name: 'Open menu' }).click()
  await small.waitForTimeout(400)
  check(await small.getByRole('link', { name: 'Group rooms' }).isVisible(), 'mobile: the menu opens')
  await small.screenshot({ path: join(SHOTS, '07-mobile-chat.png') })
  await phone.close()

  // 9. Deletion, through the interface, then checked in the database.
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' })
  const accountSection = page.locator('section').filter({ hasText: 'Delete account' })
  await accountSection.getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible' })
  await page.screenshot({ path: join(SHOTS, '08-delete-dialog.png') })
  await dialog.getByRole('button', { name: 'Delete my data' }).click()
  await page.waitForURL(`${BASE}/`, { timeout: 20_000 }).catch(() => {})
  check(new URL(page.url()).pathname === '/', 'delete: the app returns to the front door')

  const afterDelete = await api('/conversations')
  check((afterDelete.body?.items ?? []).length === 0, 'delete: no conversations are left')
  const me = await api('/me')
  check((me.body?.usage?.used ?? -1) === 0, 'delete: today’s reply count is back to zero', JSON.stringify(me.body?.usage))
  const resources = await api('/resources')
  check(resources.status === 200 && JSON.stringify(resources.body ?? {}).length > 500, 'delete: the public resource ledger is kept')

  await browser.close()

  console.log('')
  if (consoleErrors.length) {
    console.log(`Browser console errors seen (${consoleErrors.length}):`)
    for (const line of [...new Set(consoleErrors)].slice(0, 10)) console.log(`  ${line}`)
  } else {
    console.log('No browser console errors.')
  }
  console.log(`Screenshots: ${SHOTS}`)
  console.log(`${passed} passed, ${failed} failed.`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error('The check could not finish:', error)
  process.exit(1)
})
