// Types shared by the Worker (src/worker) and the app (src/app).

import type { AiProviderId } from './config'
import type { Resource } from './resources'

export type Role = 'user' | 'assistant'

export interface Conversation {
  id: string
  title: string
  model: string
  createdAt: number
  updatedAt: number
}

export interface Message {
  id: string
  conversationId: string
  role: Role
  content: string
  model: string | null
  /** True when generation stopped before the model finished. */
  interrupted: boolean
  createdAt: number
}

export interface ModelInfo {
  id: string
  name: string
  description: string
  /** Whether the Freebuff API currently offers this model. */
  available: boolean
}

export interface Me {
  user: { sub: string; name?: string; /** The sign-in provider name, even when a display name is set. */ signInName?: string; email?: string; picture?: string }
  capabilities: {
    /** An API key is configured on the server. Never the key itself. */
    ai: boolean
    /** This member stored their own provider key. */
    memberKey: boolean
    /** Whether the server can encrypt a member key. */
    keys: 'ok' | 'secret_missing'
    /** This member can add entries to the public resource ledger. */
    admin: boolean
    database: boolean
    auth: 'freebuff' | 'development'
    /** Which provider the owner's key belongs to. Never the key itself. */
    aiProvider: AiProviderId
  }
  usage: { used: number; limit: number; resetsAt: number }
}

export interface PublicResources {
  national: Resource[]
  /** State rows carry the person who checked them, so the page can name them. */
  states: Record<string, (Resource & { reviewer?: string })[]>
  lastReview: string
}

export interface ResourceReport {
  id: string
  resource_id: string
  resource_name: string | null
  reason: string
  details: string
  status: string
  created_at: number
}

export interface LedgerEntry extends Resource {
  scope: string
  reviewer: string
  retired: boolean
}

export interface KeyStatus {
  /** KEY_ENCRYPTION_SECRET is set, so a member key can be stored. */
  available: boolean
  providers: { id: string; name: string; keysUrl: string }[]
  /** The stored key, without the key itself. */
  key: { provider: string; last4: string; createdAt: number } | null
}

export interface Room {
  id: string
  name: string
  topic: string
  createdBy: string
  /** True when the signed-in member opened the room. The server checks this. */
  own: boolean
  createdAt: number
  closed: boolean
  messageCount: number
  lastAt: number | null
}

export interface RoomMessage {
  id: string
  roomId: string
  author: string
  body: string
  createdAt: number
  /** True when the signed-in member wrote it, so the page can offer delete. */
  own: boolean
}

export interface RoomPage {
  room: Room
  messages: RoomMessage[]
}

export interface ModerationReport {
  id: string
  roomId: string
  roomName: string | null
  messageId: string
  author: string | null
  excerpt: string
  reason: string
  details: string
  status: string
  createdAt: number
}

export interface Supporter {
  id: string
  name: string
  role: string
  /** The credential they hold, for example Certified Peer Support Specialist. */
  credential: string
  /** Who issued the credential, or the word Self if none. */
  credentialBody: string
  /** A state code, or US for national. */
  region: string
  bio: string
  contactKind: 'email' | 'phone'
  contact: string
  available: string
  reviewer: string
  reviewedOn: string
  retired: boolean
}

/** GET /api/admin/monitor. Counters cover this worker instance only. */
export interface MonitorStatus {
  ok: boolean
  startedAt: number
  errors: number
  lastErrorAt: number | null
  lastErrorPath: string | null
  database: 'ok' | 'missing' | 'error'
  ai: boolean
  aiProvider: AiProviderId
  auth: 'freebuff' | 'development' | 'off'
  counts: {
    conversations: number
    messages: number
    rooms: number
    roomMessages: number
    moderationReports: number
    resourceReports: number
    supporters: number
    resources: number
  }
}

/** Server-sent events on POST /api/chat. */
export type ChatEvent =
  | { type: 'start'; conversation: Conversation; userMessage: Message; assistantMessageId: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: Message; usage: Me['usage'] }
  | { type: 'error'; code: string; message: string }
