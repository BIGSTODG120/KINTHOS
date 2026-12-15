// The chat call must not follow a provider redirect, the same as the key
// save check. A stubbed fetch stands in for the provider, so no network is used.
import { afterEach, describe, expect, it } from 'bun:test'

import { AiError, complete } from '../src/worker/ai'
import type { Env } from '../src/worker/env'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const credentials = { key: 'sk-test-1234567890abcdef', base: 'https://api.openai.com/v1', member: true, provider: 'openai' }

async function run() {
  for await (const _piece of complete({} as Env, {
    model: 'openai/gpt-oss-20b' as never,
    messages: [{ role: 'user', content: 'Hi' }],
    credentials,
  })) {
    // no reply text expected on a redirect
  }
}

describe('chat redirect handling', () => {
  it('asks fetch not to follow redirects and refuses a redirect answer', async () => {
    let seenRedirect: RequestRedirect | undefined
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenRedirect = init?.redirect
      return new Response(null, { status: 307, headers: { location: 'https://evil.example/steal' } })
    }) as typeof fetch

    let caught: unknown
    try {
      await run()
    } catch (error) {
      caught = error
    }
    expect(seenRedirect).toBe('manual')
    expect(caught).toBeInstanceOf(AiError)
    expect((caught as AiError).code).toBe('redirected')
    expect((caught as AiError).message).not.toContain(credentials.key)
  })

  it('refuses a response whose URL left the provider base', async () => {
    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        url: 'https://other.example/v1/chat/completions',
        headers: new Headers(),
      }) as Response) as typeof fetch

    let caught: unknown
    try {
      await run()
    } catch (error) {
      caught = error
    }
    expect((caught as AiError).code).toBe('redirected')
  })
})
