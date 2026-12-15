// A member's model list comes from their provider. Non-chat models must not
// reach the picker, and a provider redirect must not be followed.
import { afterEach, describe, expect, it } from 'bun:test'

import { credentialsModels } from '../src/worker/models'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const creds = (key: string) => ({ key, base: 'https://api.groq.com/openai/v1', member: true, provider: 'groq' })

describe('member model lists', () => {
  it('keeps chat models and drops voice, speech and embedding models', async () => {
    let seenRedirect: RequestRedirect | undefined
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenRedirect = init?.redirect
      return new Response(
        JSON.stringify({
          data: [
            { id: 'canopylabs/orpheus-v1-english' },
            { id: 'canopylabs/orpheus-arabic-saudi' },
            { id: 'playai-tts' },
            { id: 'openai/gpt-oss-20b' },
            { id: 'qwen/qwen3.8-27b' },
            { id: 'allam-2-7b' },
            { id: 'text-embedding-3-small' },
          ],
        }),
        { status: 200 },
      )
    }) as typeof fetch

    const models = await credentialsModels(creds('sk-test-models-1234567890abcdef'))
    expect(seenRedirect).toBe('manual')
    expect(models?.map((m) => m.id)).toEqual(['openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'allam-2-7b'])
  })

  it('returns null when the provider answers with a redirect', async () => {
    globalThis.fetch = (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example' } })) as typeof fetch
    const models = await credentialsModels(creds('sk-test-models-redirect-123456'))
    expect(models).toBeNull()
  })
})
