// Checks the production build with the network off: the app must still open
// and show 988 and 911 on every page. Run it from the project root:
//
//   bun scripts/offline-check.mjs
//
// It builds the app, starts `vite preview` on a free port, drives a real
// headless Chrome over the DevTools protocol, then stops the browser and the
// server. No browser package is needed: it uses a Chrome or Edge already on
// this computer. Set CHROME_PATH to use a different binary.
//
// Flags:
//   --skip-build   reuse the current dist/ instead of building again

import { spawn, spawnSync } from 'node:child_process'

// The project runs on Bun. `node` cannot run `bun run` or `bun x`.
const BUN = process.env.BUN ?? 'bun'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const skipBuild = process.argv.includes('--skip-build')

let failed = 0
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`)
  if (!ok) failed++
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(read, timeout = 15000, step = 100) {
  const end = Date.now() + timeout
  for (;;) {
    try {
      const value = await read()
      if (value) return value
    } catch {
      // Not ready yet.
    }
    if (Date.now() > end) return null
    await sleep(step)
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function findChrome() {
  const candidates = []
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH)
  const cache = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : ''
  if (cache && existsSync(cache)) {
    const builds = readdirSync(cache)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    for (const build of builds) candidates.push(join(cache, build, 'chrome-win64', 'chrome.exe'))
  }
  const pf = process.env.PROGRAMFILES ?? 'C:/Program Files'
  const pf86 = process.env['PROGRAMFILES(X86)'] ?? 'C:/Program Files (x86)'
  const local = process.env.LOCALAPPDATA ?? ''
  candidates.push(
    join(pf, 'Google/Chrome/Application/chrome.exe'),
    join(pf86, 'Google/Chrome/Application/chrome.exe'),
    join(local, 'Google/Chrome/Application/chrome.exe'),
    join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    join(pf, 'Microsoft/Edge/Application/msedge.exe'),
  )
  return candidates.find((path) => path && existsSync(path)) ?? null
}

function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {
    child.kill('SIGKILL')
  }
}

/** A very small DevTools protocol client: one flattened page session. */
class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      const waiting = message.id ? this.pending.get(message.id) : null
      if (waiting) {
        this.pending.delete(message.id)
        if (message.error) waiting.reject(new Error(`${message.error.message} (${message.error.code})`))
        else waiting.resolve(message.result)
      }
    })
  }

  send(method, params = {}, sessionId) {
    const id = ++this.id
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify(payload))
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`${method} did not answer in 20 s`))
      }, 20000)
    })
  }

  close() {
    try {
      this.ws.close()
    } catch {
      // Already closed.
    }
  }
}

const BAR = `(() => {
  const bar = [...document.querySelectorAll('[role="status"]')].find((el) => /You are offline/.test(el.textContent || ''))
  if (!bar) return null
  const note = [...bar.querySelectorAll('span')].find((el) => /You are offline/.test(el.textContent || ''))
  const links = [...bar.querySelectorAll('a')].map((a) => {
    const rect = a.getBoundingClientRect()
    return { href: a.getAttribute('href'), text: (a.textContent || '').trim(), top: rect.top, right: rect.right, bottom: rect.bottom }
  })
  const box = note ? note.getBoundingClientRect() : null
  return {
    links,
    noteHeight: box ? box.height : null,
    viewport: window.innerWidth,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }
})()`

let preview = null
let chrome = null
let profile = null
let cdp = null

try {
  // 1. Build.
  if (skipBuild) {
    const built = existsSync(join(root, 'dist', 'client', 'index.html'))
    check('a production build is present', built, built ? 'dist/client/index.html' : 'run bun run build')
    if (!built) throw new Error('Build missing')
  } else {
    console.log('Building the app...')
    const build = spawnSync(BUN, ['run', 'build'], { cwd: root, stdio: 'inherit', shell: false })
    check('the production build passes', build.status === 0, `exit ${build.status}`)
    if (build.status !== 0) throw new Error('Build failed')
  }

  // 2. Serve the build.
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  preview = spawn(BUN, ['x', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  })
  let previewLog = ''
  preview.stdout.on('data', (chunk) => (previewLog += chunk))
  preview.stderr.on('data', (chunk) => (previewLog += chunk))

  const health = await waitFor(async () => {
    const res = await fetch(`${base}/api/health`)
    const body = await res.json().catch(() => ({}))
    return res.ok && body.ok === true ? body : null
  }, 60000, 250)
  check('the preview server answers /api/health', Boolean(health), health ? base : previewLog.trim().split('\n').slice(-3).join(' | '))
  if (!health) throw new Error('Preview server did not start')

  // 3. Start a real browser.
  const binary = findChrome()
  check('a Chrome or Edge binary is available', Boolean(binary), binary ?? 'set CHROME_PATH')
  if (!binary) throw new Error('No browser binary')

  profile = join(tmpdir(), `kinthos-offline-${Date.now()}`)
  const debugPort = await freePort()
  chrome = spawn(binary, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${debugPort}`,
    '--window-size=390,844',
    'about:blank',
  ], { stdio: 'ignore', detached: process.platform !== 'win32' })

  const target = await waitFor(async () => {
    const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`)
    return res.ok ? res.json() : null
  }, 30000, 200)
  check('the browser opens a debugging port', Boolean(target), target ? target.Browser : 'no answer')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('DevTools socket failed')), { once: true })
  })
  cdp = new Cdp(ws)

  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
  cdp.session = sessionId
  await cdp.send('Page.enable', {}, sessionId)
  await cdp.send('Runtime.enable', {}, sessionId)
  await cdp.send('Network.enable', {}, sessionId)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId)

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const setOffline = (offline) => cdp.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId)
  const navigate = async (path) => {
    await cdp.send('Page.navigate', { url: base + path }, sessionId)
    const ready = await waitFor(async () => (await evaluate('document.readyState')) === 'complete', 20000, 150)
    if (!ready) throw new Error(`The page did not finish loading ${path}`)
  }
  const bar = () => waitFor(() => evaluate(BAR), 12000, 150)

  // 4. Load once online and let the service worker take the page.
  await navigate('/')
  const title = await evaluate('document.title')
  check('the home page loads from the production build', /KINTHOS/.test(title ?? ''), title)

  const sw = await waitFor(async () => {
    // This is an expression for Runtime.evaluate, so the function must be called.
    const state = await evaluate(`(async () => {
      if (!('serviceWorker' in navigator)) return null
      const registration = await navigator.serviceWorker.getRegistration()
      const controller = navigator.serviceWorker.controller
      const cached = await caches.match('/')
      return registration && controller && cached ? { scope: registration.scope } : null
    })()`)
    return state?.scope ?? null
  }, 20000, 250)
  check('the service worker controls the page and keeps the shell', Boolean(sw), sw ? sw.scope : 'not registered')

  // 5. Network off, then every public and member page must still open.
  await setOffline(true)
  await sleep(300)
  check('the browser reports no network', (await evaluate('navigator.onLine')) === false)

  await navigate('/')
  const home = await bar()
  check('the home page shows the offline bar', Boolean(home))
  const hrefs = (home?.links ?? []).map((link) => link.href)
  check('the bar carries 988 and 911 as phone links', hrefs.includes('tel:988') && hrefs.includes('tel:911'), hrefs.join(' '))
  check('the bar fits the phone width', home ? !home.overflow && home.viewport === 390 : false, home ? `viewport ${home.viewport}` : 'no bar')
  const [first, second] = home?.links ?? []
  check('the two buttons sit side by side', Boolean(first && second) && Math.abs(first.top - second.top) <= 2, first && second ? `tops ${Math.round(first.top)} and ${Math.round(second.top)}` : 'no buttons')
  check('the message stays on one line', Boolean(home && home.noteHeight !== null) && home.noteHeight <= 24, home?.noteHeight !== null ? `height ${home?.noteHeight?.toFixed(1)} px` : 'no message')

  await navigate('/resources')
  check('the resources page shows the offline bar', Boolean(await bar()))

  await navigate('/app')
  check('the chat page shows the offline bar', Boolean(await bar()))

  // 6. Back online, the bar must leave without a reload.
  await setOffline(false)
  const gone = await waitFor(async () => (await evaluate(BAR)) === null, 8000, 200)
  check('the bar clears when the network returns', Boolean(gone))

  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll offline checks passed on the production build.')
} catch (error) {
  console.log(`FAIL the check could not finish (${error.message})`)
  failed++
} finally {
  cdp?.close()
  killTree(chrome)
  killTree(preview)
  if (profile) {
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // A file can stay locked for a moment; it lives in the temp folder.
    }
  }
}

process.exit(failed ? 1 : 0)
