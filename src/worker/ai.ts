// The Freebuff API client. The API is OpenAI-compatible (chat completions),
// so this is a thin layer: one request per reply, streamed when the model
// supports it, with the API's errors turned into messages the app can show.
// The key is read from env here and nowhere else.

import { MAX_OUTPUT_TOKENS, OWNER_PROVIDERS, PROVIDER_MODELS, modelsFor, type AiProviderId, type ModelId } from '../shared/config'
import type { Env } from './env'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export class AiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 502,
  ) {
    super(message)
  }
}

/** The provider the owner's key belongs to. FreeBuff unless OWNER_AI_PROVIDER says Groq. */
export const ownerProvider = (env: Env): AiProviderId => (env.OWNER_AI_PROVIDER === 'groq' ? 'groq' : 'freebuff')

/** The owner's key. OWNER_AI_KEY wins, so a Groq key never sits in a FreeBuff name. */
export const ownerKey = (env: Env) => env.OWNER_AI_KEY || env.FREEBUFF_API_KEY

export const aiConfigured = (env: Env) => Boolean(ownerKey(env))

const apiBase = (env: Env) =>
  (ownerProvider(env) === 'freebuff' && env.FREEBUFF_API_BASE_URL ? env.FREEBUFF_API_BASE_URL : OWNER_PROVIDERS[ownerProvider(env)].baseUrl).replace(/\/$/, '')

function headers(key: string): HeadersInit {
  return { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json' }
}

export const isModelFor = (provider: string, value: unknown): value is string =>
  typeof value === 'string' && modelsFor(provider).some((m) => m.id === value)

/** Any model this app knows, for a stored conversation whose provider may have changed. */
export const isKnownModel = (value: unknown): value is string =>
  typeof value === 'string' && Object.values(PROVIDER_MODELS).some((models) => models.some((m) => m.id === value))

// What the API offers, cached per isolate. Only the models in MODELS are kept;
// the API lists hundreds. A failed fetch yields null and the app carries on
// assuming every configured model exists and none streams, which always works.
type Capabilities = { streaming: boolean }
const MODELS_TTL = 10 * 60_000
let modelCache: { at: number; models: Map<string, Capabilities> } | undefined
let modelInflight: Promise<Map<string, Capabilities> | null> | undefined

export function availableModels(env: Env): Promise<Map<string, Capabilities> | null> {
  // Only the FreeBuff API answers this shape. Other providers are assumed to
  // offer every model in their list, and to stream.
  if (ownerProvider(env) !== 'freebuff') return Promise.resolve(null)
  if (modelCache && Date.now() - modelCache.at < MODELS_TTL) return Promise.resolve(modelCache.models)
  modelInflight ??= (async () => {
    try {
      const key = ownerKey(env)
      const base = apiBase(env)
      const response = await fetch(`${base}/models`, {
        headers: key ? { authorization: `Bearer ${key}` } : {},
        redirect: 'manual',
        signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok || (response.url && !response.url.startsWith(base))) return null
      const body = (await response.json()) as { data?: { id: string; capabilities?: { streaming?: boolean } }[] }
      const models = new Map<string, Capabilities>()
      for (const model of body.data ?? []) {
        if (isModelFor('freebuff', model.id)) models.set(model.id, { streaming: Boolean(model.capabilities?.streaming) })
      }
      modelCache = { at: Date.now(), models }
      return models
    } catch {
      return null
    } finally {
      modelInflight = undefined
    }
  })()
  return modelInflight
}

/** Turns an API failure into something safe to show. Never includes the key. */
async function failure(response: Response): Promise<AiError> {
  let code = ''
  let detail = ''
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } }
    code = body.error?.code ?? ''
    detail = (body.error?.message ?? '').slice(0, 160)
  } catch {
    /* not JSON */
  }
  const status = response.status
  if (status === 401) return new AiError('invalid_key', 'The API key was rejected. Check the key in Settings, or OWNER_AI_KEY.', 503)
  if (status === 402) return new AiError('no_credits', 'This app is out of API credits.', 503)
  if (status === 403 && code === 'model_not_allowed') return new AiError('model_not_allowed', 'The API key cannot use this model.', 503)
  if (status === 403) return new AiError('key_disabled', 'The API key is paused or disabled.', 503)
  if (status === 404) return new AiError('model_unavailable', 'This model is not available right now. Try another.', 503)
  if (status === 429) return new AiError('busy', 'The model is busy. Try again in a moment.', 429)
  if (status === 400) return new AiError('refused', detail ? `The request was refused: ${detail}` : 'The request was refused.', 400)
  return new AiError('unavailable', 'The model is unavailable right now. Try again shortly.', 503)
}

/**
 * One reply, as text pieces. Streams token by token when the model supports
 * streaming, otherwise yields the whole reply once. `signal` aborts the
 * upstream request; the API's own deadline is 270 seconds.
 */
export async function* complete(
  env: Env,
  input: { model: ModelId; messages: ChatMessage[]; signal?: AbortSignal; credentials: { key: string; base: string; member: boolean; provider: string } },
): AsyncGenerator<string> {
  // A member's own provider is assumed to stream: every OpenAI-compatible
  // provider this app accepts does, and the non-streaming path needs no model
  // list.
  const capabilities = input.credentials.member ? null : await availableModels(env)
  // A member's provider and Groq both stream. FreeBuff is asked first.
  const stream = input.credentials.member || input.credentials.provider !== 'freebuff' ? true : (capabilities?.get(input.model)?.streaming ?? false)
  const timeout = AbortSignal.timeout(240_000)
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout

  const expectedBase = input.credentials.member ? input.credentials.base : apiBase(env)
  let response: Response
  try {
    response = await fetch(`${expectedBase}/chat/completions`, {
      method: 'POST',
      headers: headers(input.credentials.key),
      body: JSON.stringify({ model: input.model, messages: input.messages, max_tokens: MAX_OUTPUT_TOKENS, stream }),
      redirect: 'manual',
      signal,
    })
  } catch (error) {
    if (input.signal?.aborted) return
    if (timeout.aborted) throw new AiError('timeout', 'The model took too long to answer.', 504)
    throw new AiError('network', input.credentials.member ? 'Could not reach your API provider.' : 'Could not reach the Freebuff API.', 503)
  }
  // Redirects are not followed, the same as the key check. The key must only
  // ever reach the configured provider host.
  if ((response.status >= 300 && response.status < 400) || (response.url && !response.url.startsWith(expectedBase))) {
    throw new AiError('redirected', 'The API redirected the request to another address, so it was refused.', 502)
  }
  if (!response.ok) throw await failure(response)

  if (!stream) {
    const body = (await response.json()) as { choices?: { message?: { content?: string | null } }[] }
    const text = body.choices?.[0]?.message?.content
    if (typeof text !== 'string') throw new AiError('malformed', 'The model returned an empty reply.', 502)
    yield text
    return
  }

  yield* readSse(response, { client: input.signal, timeout })
}

/** Reads an OpenAI-style SSE body, yielding each delta's text. */
async function* readSse(response: Response, signals: { client?: AbortSignal; timeout: AbortSignal }): AsyncGenerator<string> {
  if (!response.body) throw new AiError('malformed', 'The model returned no reply.', 502)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      let end: number
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const event = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        const data = event
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .join('\n')
        if (!data || data === '[DONE]') continue
        let chunk: { choices?: { delta?: { content?: string | null } }[]; error?: { message?: string } }
        try {
          chunk = JSON.parse(data)
        } catch {
          throw new AiError('malformed', 'The reply was interrupted.', 502)
        }
        if (chunk.error) throw new AiError('unavailable', 'The model stopped unexpectedly.', 502)
        const text = chunk.choices?.[0]?.delta?.content
        if (text) yield text
      }
    }
  } catch (error) {
    if (error instanceof AiError) throw error
    // The client went away; the caller keeps what arrived.
    if (signals.client?.aborted) return
    if (signals.timeout.aborted) throw new AiError('timeout', 'The model took too long to answer.', 504)
    throw new AiError('interrupted', 'The reply was interrupted.', 502)
  } finally {
    reader.releaseLock()
  }
}
