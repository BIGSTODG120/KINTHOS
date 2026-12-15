// The product's configuration, shared by the Worker and the app. Most
// customisation happens here: the name, the assistant's instructions, which
// models people may pick, and the usage limits that protect the API credits.

export const BRAND = 'KINTHOS'
export const TAGLINE = 'Human connection first. AI-guided navigation. Built for everyone.'

/** What the assistant is told before every conversation. */
export const SYSTEM_PROMPT = `You are ${BRAND}, a calm guide inside a peer support app. Be clear, warm and direct. Say you are an AI. Do not diagnose, prescribe, give treatment advice or claim to be a peer specialist or clinician. Match the length of your answer to the question: short for simple ones, structured for complex ones. Use Markdown when it helps (lists, headings), never for decoration. If you are unsure, say so. If someone may be in danger, stop ordinary guidance and point to 988 by call or text, and 988 then press 1 for veterans.`

export interface ModelOption {
  id: string
  name: string
  description: string
}

/**
 * Models people may choose on the FreeBuff API, in picker order. Ids are
 * Freebuff model ids (GET https://freebuff.com/api/v1/paid/models lists them).
 * The Worker refuses any model not in the active provider's list, so this is
 * also the spending allowlist.
 */
export const MODELS: ModelOption[] = [
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', description: 'Fast, for everyday questions' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', description: 'Careful writing and analysis' },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', description: 'Broad knowledge' },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', description: 'Long documents' },
]
export type ModelId = string
export const DEFAULT_MODEL: ModelId = MODELS[0].id

/** The owner's key can come from FreeBuff or from Groq's free tier. */
export type AiProviderId = 'freebuff' | 'groq'

/** Groq's free tier models. These ids belong to Groq, not to FreeBuff. */
export const GROQ_MODELS: ModelOption[] = [
  { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', description: 'Careful writing and analysis' },
  { id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', description: 'Fast, for everyday questions' },
]

export const PROVIDER_MODELS: Record<AiProviderId, ModelOption[]> = { freebuff: MODELS, groq: GROQ_MODELS }

/** Models for a provider. A member provider without a list falls back to FreeBuff. */
export const modelsFor = (provider: string): ModelOption[] => PROVIDER_MODELS[provider as AiProviderId] ?? MODELS
export const defaultModelFor = (provider: string): ModelId => modelsFor(provider)[0]?.id ?? DEFAULT_MODEL

/** Per-user limits. Messages are counted per UTC day. */
export const DAILY_MESSAGE_LIMIT = 50
/** How much history goes to the model with each message. */
export const MAX_CONTEXT_MESSAGES = 24
export const MAX_MESSAGE_CHARS = 8_000
export const MAX_OUTPUT_TOKENS = 2_048

/**
 * The chooser on an empty chat. A label is what the person reads. The prompt
 * fills the composer, so the person can change it before sending. Nothing is
 * sent on a click.
 */
export const SUPPORT_OPTIONS = [
  { label: 'Someone may be in danger', prompt: 'Someone I care about may be in danger. What do I say, and who do I call?' },
  { label: 'Find help in my state', prompt: 'Which resources are listed for my state, and what number do I call?' },
  { label: 'Talk to someone who gets it', prompt: 'How do I find a peer supporter who has been through something like this?' },
  { label: 'Start a hard conversation', prompt: 'How do I start a conversation with someone who is struggling?' },
  { label: 'Understand peer support', prompt: 'What is peer support, and what is it not?' },
  { label: 'Make a plan for this week', prompt: 'Help me write down what I want to work on this week.' },
] as const

/** Why a member can flag a room message. The Worker refuses any other value. */
export const MESSAGE_REPORT_REASONS = [
  { id: 'harmful', label: 'It harms or threatens someone' },
  { id: 'crisis', label: 'Someone may be in danger' },
  { id: 'private_info', label: 'It shares private information' },
  { id: 'spam', label: 'It is spam or a sales pitch' },
  { id: 'other', label: 'Something else' },
] as const
export type MessageReportReason = (typeof MESSAGE_REPORT_REASONS)[number]['id']

/** The Freebuff API, unless FREEBUFF_API_BASE_URL says otherwise. */
export const FREEBUFF_API_URL = 'https://freebuff.com/api/v1/paid'
/** Where the app's owner creates and funds an API key. */
export const FREEBUFF_API_KEYS_URL = 'https://freebuff.com/account/api'

/** Where each owner key comes from. Groq's free tier needs no credit card. */
export const OWNER_PROVIDERS: Record<AiProviderId, { name: string; baseUrl: string; keysUrl: string }> = {
  freebuff: { name: 'FreeBuff', baseUrl: FREEBUFF_API_URL, keysUrl: FREEBUFF_API_KEYS_URL },
  groq: { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keysUrl: 'https://console.groq.com/keys' },
}
