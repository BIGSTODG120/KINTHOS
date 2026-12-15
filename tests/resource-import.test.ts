import { describe, expect, it } from 'bun:test'

import { STATE_CODES, validateEntry } from '../scripts/resources-import.mjs'

const good = {
  scope: 'NC',
  name: 'Wake County crisis line',
  what: 'A local line that answers calls from Wake County residents at any hour.',
  url: 'https://example.org/crisis',
  phone: '919-555-0100',
  text: '',
  hours: '24 hours a day',
  reviewer: 'Ledger Test',
}

describe('the state resource import check', () => {
  it('reads every state code from the app list', () => {
    expect(STATE_CODES.size).toBe(51)
    expect(STATE_CODES.has('NC')).toBe(true)
    expect(STATE_CODES.has('DC')).toBe(true)
    expect(STATE_CODES.has('ZZ')).toBe(false)
  })

  it('passes a complete entry', () => {
    expect(validateEntry(good)).toEqual([])
    expect(validateEntry({ ...good, scope: 'US', text: '838255' })).toEqual([])
  })

  it('refuses a missing reviewer and a short reviewer', () => {
    const { reviewer: _omit, ...missing } = good
    expect(validateEntry(missing)).toContain('reviewer is required: the name of the person who checked this entry.')
    expect(validateEntry({ ...good, reviewer: 'A' })).toContain('reviewer is required: the name of the person who checked this entry.')
    expect(validateEntry({ ...good, reviewer: '  ' })).toContain('reviewer is required: the name of the person who checked this entry.')
  })

  it('refuses a link that is not https', () => {
    for (const url of ['http://example.org', 'javascript:alert(1)', 'example.org', 'https://']) {
      expect(validateEntry({ ...good, url }).join(' ')).toContain('url must start with https://.')
    }
  })

  it('refuses a scope that is not US or a real state', () => {
    expect(validateEntry({ ...good, scope: 'ZZ' }).join(' ')).toContain('scope must be US')
    expect(validateEntry({ ...good, scope: '' }).join(' ')).toContain('scope must be US')
  })

  it('refuses a bad phone and accepts a good one', () => {
    expect(validateEntry({ ...good, phone: 'call us' }).join(' ')).toContain('phone must be digits')
    expect(validateEntry({ ...good, phone: '919-555-0100' })).toEqual([])
    expect(validateEntry({ ...good, phone: '+1 (919) 555-0100' })).toEqual([])
    expect(validateEntry({ ...good, phone: '' })).toEqual([])
  })

  it('refuses a bad text code and a short answer', () => {
    expect(validateEntry({ ...good, text: 'abc' }).join(' ')).toContain('text must be an SMS short code')
    expect(validateEntry({ ...good, what: 'too short' }).join(' ')).toContain('what must be 10 to 600 characters.')
    expect(validateEntry(null).join(' ')).toContain('not an object')
  })
})
