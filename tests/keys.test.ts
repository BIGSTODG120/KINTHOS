import { describe, expect, it } from 'bun:test'

import { decryptKey, encryptKey, keyContext, keyLooksValid, keysAvailable, providerById, PROVIDERS } from '../src/worker/keys'
import type { Env } from '../src/worker/env'

const SECRET = 'test-secret-that-is-at-least-32-chars-long'
const env = { KEY_ENCRYPTION_SECRET: SECRET } as Env

describe('member key encryption', () => {
  it('round-trips a key and never stores the plain text', async () => {
    const plain = 'sk-test-1234567890abcdef'
    const { iv, ciphertext } = await encryptKey(SECRET, plain)
    expect(iv).not.toContain(plain)
    expect(ciphertext).not.toContain(plain)
    expect(ciphertext).not.toContain('sk-test')
    expect(await decryptKey(SECRET, iv, ciphertext)).toBe(plain)
  })

  it('uses a fresh IV every time', async () => {
    const one = await encryptKey(SECRET, 'same-key-value-123456')
    const two = await encryptKey(SECRET, 'same-key-value-123456')
    expect(one.iv).not.toBe(two.iv)
    expect(one.ciphertext).not.toBe(two.ciphertext)
  })

  it('refuses a different secret and a changed ciphertext', async () => {
    const { iv, ciphertext } = await encryptKey(SECRET, 'sk-test-1234567890abcdef')
    await expect(decryptKey('another-secret-at-least-32-characters', iv, ciphertext)).rejects.toThrow()
    const bytes = atob(ciphertext).split('')
    bytes[0] = String.fromCharCode(bytes[0].charCodeAt(0) ^ 1)
    await expect(decryptKey(SECRET, iv, btoa(bytes.join('')))).rejects.toThrow()
  })

  it('requires a long server secret', () => {
    expect(keysAvailable(env)).toBe(true)
    expect(keysAvailable({ KEY_ENCRYPTION_SECRET: 'short' } as Env)).toBe(false)
    expect(keysAvailable({} as Env)).toBe(false)
  })

  it('binds the ciphertext to one member and one provider', async () => {
    const plain = 'sk-test-1234567890abcdef'
    const context = keyContext('alice', 'openai')
    const { iv, ciphertext } = await encryptKey(SECRET, plain, context)
    expect(await decryptKey(SECRET, iv, ciphertext, context)).toBe(plain)
    // A row copied to another member or another provider does not decrypt.
    await expect(decryptKey(SECRET, iv, ciphertext, keyContext('bob', 'openai'))).rejects.toThrow()
    await expect(decryptKey(SECRET, iv, ciphertext, keyContext('alice', 'groq'))).rejects.toThrow()
    await expect(decryptKey(SECRET, iv, ciphertext)).rejects.toThrow()
  })
})

describe('the shape of a pasted key', () => {
  it('accepts printable key text and refuses spaces, short text and other characters', () => {
    expect(keyLooksValid('sk-proj-1234567890abcdef')).toBe(true)
    expect(keyLooksValid('gsk_1234567890123456')).toBe(true)
    expect(keyLooksValid('short')).toBe(false)
    expect(keyLooksValid('sk-test key with space')).toBe(false)
    expect(keyLooksValid('sk-test-1234567890\nabc')).toBe(false)
    expect(keyLooksValid('sk-test-1234567890éabc')).toBe(false)
    expect(keyLooksValid(42)).toBe(false)
    expect(keyLooksValid(null)).toBe(false)
  })
})

describe('providers', () => {
  it('accepts only the fixed list, all https', () => {
    expect(PROVIDERS.length).toBeGreaterThan(0)
    for (const provider of PROVIDERS) expect(provider.baseUrl.startsWith('https://')).toBe(true)
    expect(providerById('openai')?.baseUrl).toBe('https://api.openai.com/v1')
    expect(providerById('https://evil.test')).toBeUndefined()
  })
})
