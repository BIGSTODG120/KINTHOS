// Checks the resource ledger against the local D1 storage that the dev server
// uses. Run it while the server is up:
//
//   bun run dev            (in one terminal)
//   bun scripts/d1-check.mjs
//
// This is the real D1 binding through workerd, not a stand-in. It adds one
// entry, reports a problem, closes the report, and removes the entry.

const base = process.env.BASE ?? 'http://127.0.0.1:5173'
const origin = base
let failed = 0

const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ` (${extra})` : ''}`)
  if (!ok) failed++
}

const json = async (path, init = {}) => {
  const res = await fetch(base + path, { ...init, headers: { accept: 'application/json', Origin: origin, ...(init.body ? { 'content-type': 'application/json' } : {}), ...(init.headers ?? {}) } })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

const publicList = await json('/api/resources')
check('public list answers', publicList.status === 200)
check('four national entries are seeded', publicList.body.national?.length === 4)

const created = await json('/api/admin/reviews', {
  method: 'PUT',
  body: JSON.stringify({
    scope: 'NC',
    name: 'D1 check entry',
    what: 'A temporary entry written by the D1 check, removed at the end of the run.',
    url: 'https://example.org/d1-check',
    phone: '919-555-0100',
    hours: '24 hours a day',
    reviewer: 'D1 check',
  }),
})
check('admin can add an entry', created.status === 200, `status ${created.status}`)
const id = created.body.id

const listed = await json('/api/resources')
check('the entry appears in public', (listed.body.states?.NC ?? []).some((row) => row.id === id))
check('the entry carries today and the reviewer', listed.body.states?.NC?.[0]?.reviewed === new Date().toISOString().slice(0, 10) && listed.body.states?.NC?.[0]?.reviewer === 'D1 check')

const reported = await json('/api/resources/report', { method: 'POST', body: JSON.stringify({ id, reason: 'wrong_hours', details: 'D1 check report' }) })
check('a report is accepted', reported.status === 201, `status ${reported.status}`)

const reports = await json('/api/admin/reviews/reports')
const mine = reports.body.items?.find((report) => report.resource_id === id)
check('the report reaches the admin queue', Boolean(mine))

if (mine) {
  const closed = await json(`/api/admin/reviews/reports/${mine.id}`, { method: 'PATCH' })
  check('the report can be closed', closed.status === 200)
}

const removed = await json(`/api/admin/reviews/${id}`, { method: 'DELETE' })
check('the entry can be removed', removed.status === 200)
const after = await json('/api/resources')
check('the removed entry is gone from public', !(after.body.states?.NC ?? []).some((row) => row.id === id))

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll ledger checks passed on real D1.')
process.exit(failed ? 1 : 0)
