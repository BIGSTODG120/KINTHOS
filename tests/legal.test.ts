// The legal pages must stay true as the app changes. These checks read the
// source from disk: one date, no hard-coded second date, and no placeholder
// wording that promises a fill-in later.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'

import { LEGAL_UPDATED } from '../src/app/components/Legal'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const terms = read('src/app/pages/Terms.tsx')
const privacy = read('src/app/pages/Privacy.tsx')
const legal = read('src/app/components/Legal.tsx')
const license = read('LICENSE')

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

describe('the legal date', () => {
  it('is written as day, month name and year', () => {
    expect(LEGAL_UPDATED).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/)
  })

  it('is a real day and is not in the future', () => {
    const [day, month, year] = LEGAL_UPDATED.split(' ')
    const index = MONTHS.indexOf(month)
    expect(index).toBeGreaterThanOrEqual(0)
    const date = new Date(Number(year), index, Number(day))
    expect(date.getDate()).toBe(Number(day))
    expect(date.getMonth()).toBe(index)
    expect(date.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('lives in one place and is shown by the shared frame', () => {
    expect(legal).toContain('export const LEGAL_UPDATED')
    expect(legal).toContain('Last updated {LEGAL_UPDATED}')
    expect(terms).toContain('LegalPage')
    expect(privacy).toContain('LegalPage')
  })
})

describe('no second date and no placeholder', () => {
  it('does not hard-code an effective date on either page', () => {
    for (const page of [terms, privacy]) {
      expect(page).not.toMatch(/Effective\s+\d{1,2}\s+[A-Z][a-z]+\s+\d{4}/)
      expect(page).not.toMatch(/\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}/)
    }
  })

  it('does not promise a fill-in later', () => {
    for (const page of [terms, privacy]) {
      expect(page).not.toContain('not named yet')
      expect(page).not.toContain('not in the app yet')
      expect(page).not.toContain('before launch')
      expect(page).not.toContain('TODO')
      expect(page).not.toContain('[insert')
    }
  })

  it('says what changed on each page', () => {
    expect(terms).toContain('What changed')
    expect(privacy).toContain('What changed')
  })
})

describe('the license and the owner', () => {
  it('ships the AGPL-3.0 license text', () => {
    expect(license.startsWith('GNU AFFERO GENERAL PUBLIC LICENSE')).toBe(true)
    expect(license).toContain('Version 3, 19 November 2007')
    expect(license).toContain('END OF TERMS AND CONDITIONS')
    expect(license).toContain('GNU Affero General Public License')
  })

  it('names the license and the owner on the terms page', () => {
    expect(terms).toContain('AGPL-3.0-only')
    expect(terms).toContain('NYTHIS OBSIDIAN AI INC')
    expect(terms).toContain('LICENSE file')
  })

  it('names the owner, the export and the hash on the privacy page', () => {
    expect(privacy).toContain('NYTHIS OBSIDIAN AI INC')
    expect(privacy).toContain('AGPL-3.0-only')
    expect(privacy).toContain('Export your data')
    expect(privacy).toContain('one-way hash')
    expect(privacy).toContain('24 hour window')
    expect(privacy).toContain('raw IP address is never stored')
  })

  it('invents no contact email on either page', () => {
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/
    expect(terms).not.toMatch(email)
    expect(privacy).not.toMatch(email)
  })
})
