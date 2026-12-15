// Adds checked state resource entries to the ledger, many at a time, through
// the same admin route the review page uses. Every entry needs the name of
// the person who checked it, so unchecked data cannot go in.
//
//   node scripts/resources-import.mjs entries.json
//   node scripts/resources-import.mjs entries.json --dry-run
//   node scripts/resources-import.mjs entries.json --url http://127.0.0.1:5173
//
// The file is a JSON array. Each object has:
//   { scope, name, what, url, phone?, text?, hours, reviewer }
// scope is "US" or a state code such as "NC". url starts with https://.
// phone is optional. text is an optional SMS short code, digits only.
//
// Every entry is checked first with the same rules as PUT /api/admin/reviews.
// If any entry has a problem, nothing is sent and the exit code is 1. With
// --dry-run nothing is sent and the exit code is 0 when every entry passes.
//
// Requests carry the origin header of the target, so on the local dev server
// the development user passes the same-origin check. The admin email must be
// in ADMIN_EMAILS. On a deployed site with a real admin account, use the
// review page in the app instead.
//
// No dependency, no key read, no key printed.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// The state list is read from the app's own file, so the two cannot drift.
const statesFile = readFileSync(new URL('../src/shared/states.ts', import.meta.url), 'utf8')
export const STATE_CODES = new Set([...statesFile.matchAll(/code:\s*'([A-Z]{2})'/g)].map((match) => match[1]))

const textOf = (entry, key) => (typeof entry[key] === 'string' ? entry[key].trim() : '')

/** The same rules as PUT /api/admin/reviews. Returns a list of problems. */
export function validateEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return ['The entry is not an object.']
  const problems = []

  const scope = textOf(entry, 'scope')
  if (scope !== 'US' && !STATE_CODES.has(scope)) problems.push('scope must be US or a state code such as NC.')

  const name = textOf(entry, 'name')
  if (name.length < 2 || name.length > 120) problems.push('name must be 2 to 120 characters.')

  const what = textOf(entry, 'what')
  if (what.length < 10 || what.length > 600) problems.push('what must be 10 to 600 characters.')

  const url = textOf(entry, 'url')
  if (!/^https:\/\/\S+$/.test(url)) problems.push('url must start with https://.')

  const hours = textOf(entry, 'hours')
  if (hours.length < 3) problems.push('hours must say when the service answers.')

  const reviewer = textOf(entry, 'reviewer')
  if (reviewer.length < 2) problems.push('reviewer is required: the name of the person who checked this entry.')

  if (entry.phone !== undefined && entry.phone !== null && entry.phone !== '') {
    const phone = textOf(entry, 'phone')
    if (!/^[0-9+()\-. ]{3,20}$/.test(phone)) problems.push('phone must be digits with + ( ) - . or spaces, 3 to 20 characters.')
  }

  if (entry.text !== undefined && entry.text !== null && entry.text !== '') {
    const sms = textOf(entry, 'text')
    if (!/^[0-9]{3,10}$/.test(sms)) problems.push('text must be an SMS short code, digits only.')
  }

  return problems
}

function parseArgs(argv) {
  let file = ''
  let base = process.env.KINTHOS_URL || 'http://127.0.0.1:5173'
  let dryRun = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') dryRun = true
    else if (arg === '--url') base = argv[++i] ?? base
    else if (arg.startsWith('--url=')) base = arg.slice('--url='.length)
    else if (!arg.startsWith('--') && !file) file = arg
  }
  return { file, base: base.replace(/\/+$/, ''), dryRun }
}

const label = (entry, index) => {
  const name = typeof entry?.name === 'string' && entry.name.trim() ? entry.name.trim() : 'entry'
  const scope = typeof entry?.scope === 'string' && entry.scope.trim() ? ` ${entry.scope.trim()}` : ''
  return `#${index + 1}${scope} ${name}`
}

async function main() {
  const { file, base, dryRun } = parseArgs(process.argv.slice(2))
  if (!file) {
    console.log('Usage: node scripts/resources-import.mjs <file.json> [--url http://127.0.0.1:5173] [--dry-run]')
    process.exit(1)
  }

  let entries
  try {
    entries = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    console.log(`FAIL  the file could not be read as JSON: ${error?.message ?? error}`)
    process.exit(1)
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    console.log('FAIL  the file must hold a JSON array with at least one entry.')
    process.exit(1)
  }

  let bad = 0
  entries.forEach((entry, index) => {
    const problems = validateEntry(entry)
    if (problems.length) {
      bad += 1
      console.log(`FAIL  ${label(entry, index)}`)
      for (const problem of problems) console.log(`        ${problem}`)
    } else {
      console.log(`PASS  ${label(entry, index)}`)
    }
  })

  if (bad > 0) {
    console.log('')
    console.log(`${bad} of ${entries.length} entries have problems. Nothing was sent.`)
    process.exit(1)
  }

  if (dryRun) {
    console.log('')
    console.log(`Dry run: all ${entries.length} entries pass. Nothing was sent.`)
    process.exit(0)
  }

  let failed = 0
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    try {
      const response = await fetch(`${base}/api/admin/reviews`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', accept: 'application/json', origin: base },
        body: JSON.stringify(entry),
        signal: AbortSignal.timeout(15_000),
      })
      const body = await response.json().catch(() => null)
      if (response.ok && body?.id) {
        console.log(`SAVED ${label(entry, i)} -> ${body.id}`)
      } else {
        failed += 1
        console.log(`FAIL  ${label(entry, i)}: HTTP ${response.status} ${body?.message ?? body?.error ?? ''}`.trim())
      }
    } catch (error) {
      failed += 1
      console.log(`FAIL  ${label(entry, i)}: ${error?.message ?? error}`)
    }
  }

  console.log('')
  console.log(failed ? `${failed} of ${entries.length} entries were not saved.` : `All ${entries.length} entries were saved.`)
  process.exit(failed ? 1 : 0)
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) await main()
