// The knowledge files the assistant is given with every reply. These checks
// guard the two things that matter: no entry is empty or a stub, and the crisis
// entry always carries 988 and 911.

import { describe, expect, it } from 'bun:test'

import { KNOWLEDGE, knowledgePrompt } from '../src/worker/knowledge'

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

describe('the knowledge files', () => {
  it('has at least one entry and every entry is complete', () => {
    expect(KNOWLEDGE.length).toBeGreaterThan(0)
    for (const file of KNOWLEDGE) {
      expect(file.id.trim().length).toBeGreaterThan(0)
      expect(file.title.trim().length).toBeGreaterThan(0)
      expect(words(file.body)).toBeGreaterThanOrEqual(60)
      expect(words(file.body)).toBeLessThanOrEqual(200)
    }
  })

  it('uses a unique id for every entry', () => {
    const ids = KNOWLEDGE.map((file) => file.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('names 988 and 911 in the crisis entry', () => {
    const crisis = KNOWLEDGE.find((file) => file.id === 'crisis')
    expect(crisis).toBeDefined()
    expect(crisis!.body).toContain('988')
    expect(crisis!.body).toContain('911')
    expect(crisis!.body).toContain('838255')
  })

  it('keeps the house style: no em dash and no semicolon', () => {
    for (const file of KNOWLEDGE) {
      expect(file.body).not.toContain('—')
      expect(file.body).not.toContain(';')
    }
  })
})

describe('the assembled prompt', () => {
  it('carries every entry', () => {
    const prompt = knowledgePrompt()
    for (const file of KNOWLEDGE) {
      expect(prompt).toContain(file.title)
      expect(prompt).toContain(file.body)
    }
  })

  it('stays small enough to send with every reply', () => {
    expect(words(knowledgePrompt())).toBeLessThan(2500)
  })
})
