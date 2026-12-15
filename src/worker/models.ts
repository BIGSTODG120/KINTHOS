// Model lists for member keys. Every provider publishes its own ids, and they
// differ (OpenAI's `gpt-6.2-sol`, Together's `moonshotai/Kimi-K3.1-Pro`), so
// the app reads the list from the provider with the member's own key. Nothing
// here is hard-coded, and the answer is cached per key for ten minutes.

import { modelsFor, type ModelOption } from '../shared/config'
import { providerById, type Credentials } from './keys'

const TTL = 10 * 60_000
const MAX_MODELS = 50
const cache = new Map<string, { at: number; models: ModelOption[] | null }>()

// Endpoints that are not chat. The picker would only put them in the way.
// Voice models (Groq's canopylabs/orpheus, playai) are not chat either.
const NOT_CHAT = /(embed|whisper|tts|dall-e|image|audio|realtime|transcri|moderation|rerank|guard|ocr|upscal|video|flux|stable-diffusion|orpheus|playai|elevenlabs|voice|speech)/i

/** A cache key that identifies the key without keeping it in memory. */
async function cacheTag(base: string, key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  const hash = [...new Uint8Array(digest)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `${base}|${hash}`
}

/**
 * The models a reply can use. The owner's provider list is fixed in config.
 * A member's list is whatever their provider says it offers for their key.
 * Returns null when the provider cannot be read, so the caller can say so
 * instead of sending a model id the provider will refuse.
 */
export async function credentialsModels(creds: Credentials): Promise<ModelOption[] | null> {
  if (!creds.member) return modelsFor(creds.provider)
  const tag = await cacheTag(creds.base, creds.key)
  const hit = cache.get(tag)
  if (hit && Date.now() - hit.at < TTL) return hit.models
  const label = providerById(creds.provider)?.name ?? 'your provider'
  let models: ModelOption[] | null = null
  try {
    const response = await fetch(`${creds.base}/models`, {
      headers: { authorization: `Bearer ${creds.key}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
    })
    if (response.ok && (!response.url || response.url.startsWith(creds.base))) {
      const body = (await response.json()) as { data?: { id?: string }[] }
      const ids = new Set<string>()
      for (const model of body.data ?? []) {
        const id = model?.id
        if (typeof id === 'string' && id && id.length <= 120 && !NOT_CHAT.test(id)) ids.add(id)
      }
      if (ids.size) models = [...ids].slice(0, MAX_MODELS).map((id) => ({ id, name: id, description: `From ${label}` }))
    }
  } catch {
    models = null
  }
  cache.set(tag, { at: Date.now(), models })
  return models
}

/** The name to show in an error, for example "OpenAI". */
export const providerLabel = (creds: Credentials) => providerById(creds.provider)?.name ?? 'your provider'
