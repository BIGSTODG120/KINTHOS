// Fails if a real key sits in a file Git tracks, so a key cannot reach GitHub.
// Reads the tracked file list from Git, so a file covered by .gitignore is not
// scanned. Prints the file and line, and a masked key, never the whole key.
//
//   bun run secrets
//
// Exit 0 means clean. Exit 1 means a key was found, Git is missing, or a local
// env file is tracked. No network is used.

import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

// A pattern only matches a key long enough to be real. Placeholders such as
// gsk_your_key_here stay below the length, so .env.example can be tracked.
// Real sk- keys are 48 or more characters after the prefix, so a short test
// fixture in tests/ does not trip the check.
const PATTERNS = [
  ['FreeBuff key', /fb_live_[A-Za-z0-9]{20,}/g],
  ['Groq key', /gsk_[A-Za-z0-9]{30,}/g],
  ['OpenAI-style key', /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g],
  ['Google API key', /AIza[0-9A-Za-z_-]{30,}/g],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{20,}/g],
  ['Slack token', /xox[abprs]-[A-Za-z0-9-]{10,}/g],
  ['AWS access key', /AKIA[0-9A-Z]{16}/g],
  ['Private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g],
]

/** Shows enough to find the key in the file, not enough to use it. */
const mask = (value) => `${value.slice(0, 4)}...${value.slice(-2)} (${value.length} chars)`

const git = (args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })

let failed = 0
const findings = []

let tracked
try {
  tracked = git(['ls-files', '-z']).split('\0').filter(Boolean)
} catch (error) {
  console.log(`FAIL  Git could not list the tracked files: ${error.message}`)
  process.exit(1)
}

console.log(`Scanning ${tracked.length} tracked files for real keys...`)

for (const file of tracked) {
  let text
  try {
    const full = join(root, file)
    if (statSync(full).size > 2 * 1024 * 1024) continue
    text = readFileSync(full, 'utf8')
  } catch {
    continue
  }
  // Binary files (the artwork, the icons) carry no text keys.
  if (text.includes('\0')) continue

  for (const [name, pattern] of PATTERNS) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(0, match.index)
      const line = before.split('\n').length
      findings.push(`${file}:${line}  ${name}  ${mask(match[0])}`)
    }
  }
}

// A local env file must never be tracked, whatever it holds.
for (const local of ['.env', '.env.local', '.env.development', '.env.production', '.dev.vars']) {
  let isTracked = false
  try {
    git(['ls-files', '--error-unmatch', local])
    isTracked = true
  } catch {
    isTracked = false
  }
  if (isTracked) findings.push(`${local}  local env file is tracked by Git`)
}

if (findings.length) {
  failed = 1
  console.log('')
  console.log(`FAIL  ${findings.length} problem(s) found in tracked files:`)
  for (const line of findings) console.log(`  ${line}`)
  console.log('')
  console.log('Remove the value from the file, move it to an untracked .env, and')
  console.log('rotate the key with its provider. A key in Git history stays there')
  console.log('after a later commit deletes it.')
} else {
  console.log('PASS  no key patterns and no tracked env file')
}

process.exit(failed)
