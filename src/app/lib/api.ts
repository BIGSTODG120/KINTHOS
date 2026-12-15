import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type {
  Conversation,
  KeyStatus,
  LedgerEntry,
  Me,
  Message,
  ModerationReport,
  ModelInfo,
  MonitorStatus,
  PublicResources,
  ResourceReport,
  Room,
  RoomMessage,
  RoomPage,
  Supporter,
} from '../../shared/types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public resetsAt?: number,
  ) {
    super(message)
  }
}

export async function readError(response: Response): Promise<ApiError> {
  let message = response.statusText || 'Request failed.'
  let code: string | undefined
  let resetsAt: number | undefined
  try {
    const body = (await response.json()) as { error?: string; message?: string; resetsAt?: number }
    message = body.message ?? body.error ?? message
    code = body.error
    resetsAt = body.resetsAt
  } catch {
    /* no body */
  }
  return new ApiError(response.status, message, code, resetsAt)
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: { accept: 'application/json', ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!response.ok) throw await readError(response)
  return (await response.json()) as T
}

export type ConversationPage = { conversation: Conversation; messages: Message[] }

export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () => api<Me>('/me'),
    // A dropped or empty answer gets two quick retries before the Try again screen.
    retry: (count, error) =>
      count < 2 && !(error instanceof ApiError && (error.status < 500 || error.code === 'database_missing')),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    // Until an API key is configured, keep checking so the app unlocks on its
    // own once the owner adds one.
    refetchInterval: (query) => {
      const data = query.state.data
      return data && !data.capabilities.ai && !data.capabilities.memberKey ? 4_000 : false
    },
  })
export const useReports = () => useQuery({ queryKey: ['reports'],   queryFn: () => api<{ items: ResourceReport[] }>('/admin/reviews/reports'), retry: false })
export const useCloseReport = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/reviews/reports/${id}`, { method: 'PATCH' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reports'] }),
  })
}

export const useReportResource = () =>
  useMutation({ mutationFn: (input: { id: string; reason: string; details: string }) => api('/resources/report', { method: 'POST', json: input }) })

export type HistoryRow = { id: string; name: string; url: string; reviewer: string; reviewed_on: string; changed_at: number }
export const useHistory = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: ['history', id],
    queryFn: () => api<{ items: HistoryRow[] }>(`/admin/reviews/${id}/history`),
    enabled,
    retry: false,
  })

export const useLedger = () => useQuery({ queryKey: ['ledger'], queryFn: () => api<{ items: LedgerEntry[] }>('/admin/reviews'), retry: false })
export const usePublicResources = () =>
  useQuery({ queryKey: ['resources'], queryFn: () => api<PublicResources>('/resources'), staleTime: 10_000, refetchOnWindowFocus: true, retry: 1 })

// Saves the display name shown in rooms. The sign-in account is unchanged.
export function useUpdateName() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api<{ name: string }>('/me/name', { method: 'PATCH', json: { name } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  })
}

export const useKeys = () => useQuery({ queryKey: ['keys'], queryFn: () => api<KeyStatus>('/keys'), staleTime: 10_000 })

export function useSaveKey() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { provider: string; apiKey: string }) => api<KeyStatus>('/keys', { method: 'PUT', json: input }),
    onSuccess: (data) => {
      client.setQueryData(['keys'], data)
      client.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

export function useDeleteKey() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<KeyStatus>('/keys', { method: 'DELETE' }),
    onSuccess: (data) => {
      client.setQueryData(['keys'], data)
      client.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

// Group rooms. The list refreshes while it is open, so a new message appears
// without a reload; the app has no socket layer.
export const useRooms = () =>
  useQuery({ queryKey: ['rooms'], queryFn: () => api<{ items: Room[] }>('/rooms'), refetchInterval: 15_000, retry: false })

export function useCreateRoom() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; topic: string }) => api<{ room: Room }>('/rooms', { method: 'POST', json: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['rooms'] }),
  })
}

export const useRoom = (id: string | undefined) =>
  useQuery({
    queryKey: ['room', id],
    queryFn: () => api<RoomPage>(`/rooms/${id}`),
    enabled: Boolean(id),
    refetchInterval: 6_000,
    retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status < 500),
  })

// An invite link is made once per room and kept. Only the creator or a
// moderator can ask for it.
export const useRoomInvite = () =>
  useMutation({ mutationFn: (id: string) => api<{ code: string; url: string }>(`/rooms/${id}/invite`, { method: 'POST', json: {} }) })

// Opening an invite link: the code resolves to a room, or to a 404.
export const useRoomByCode = (code: string | undefined) =>
  useQuery({
    queryKey: ['room-code', code],
    queryFn: () => api<{ room: Room }>(`/rooms/by-code/${code}`),
    enabled: Boolean(code),
    retry: false,
  })

export function usePostRoomMessage(roomId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => api<{ message: RoomMessage }>(`/rooms/${roomId}/messages`, { method: 'POST', json: { body } }),
    onSuccess: ({ message }) => {
      client.setQueryData<RoomPage>(['room', roomId], (old) => (old ? { ...old, messages: [...old.messages, message] } : old))
      client.invalidateQueries({ queryKey: ['rooms'] })
    },
  })
}

export function useCloseRoom() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ room: Room }>(`/rooms/${id}`, { method: 'PATCH', json: { closed: true } }),
    onSuccess: (_, id) => {
      client.invalidateQueries({ queryKey: ['rooms'] })
      client.invalidateQueries({ queryKey: ['room', id] })
    },
  })
}

export function useDeleteRoomMessage(roomId: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (messageId: string) => api(`/rooms/${roomId}/messages/${messageId}`, { method: 'DELETE' }),
    onSuccess: (_, messageId) => {
      client.setQueryData<RoomPage>(['room', roomId], (old) => (old ? { ...old, messages: old.messages.filter((m) => m.id !== messageId) } : old))
      client.invalidateQueries({ queryKey: ['rooms'] })
    },
  })
}

// A member flags a room message. The report goes to a moderator and never
// changes the room by itself.
export const useReportMessage = () =>
  useMutation({ mutationFn: (input: { roomId: string; messageId: string; reason: string; details: string }) => api('/reports', { method: 'POST', json: input }) })

export const useModerationReports = () =>
  useQuery({ queryKey: ['moderation'], queryFn: () => api<{ items: ModerationReport[] }>('/admin/moderation/reports'), retry: false })

export const useCloseModerationReport = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/moderation/reports/${id}`, { method: 'PATCH' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['moderation'] }),
  })
}

export const useHideReportedMessage = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/moderation/reports/${id}/hide`, { method: 'POST' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['moderation'] })
      client.invalidateQueries({ queryKey: ['rooms'] })
      client.invalidateQueries({ queryKey: ['room'] })
    },
  })
}

// The peer supporter directory. Public list, admin edits.
export const useSupporters = () =>
  useQuery({ queryKey: ['supporters'], queryFn: () => api<{ items: Supporter[] }>('/supporters'), staleTime: 30_000, retry: 1 })
export const useAdminSupporters = () =>
  useQuery({ queryKey: ['admin-supporters'], queryFn: () => api<{ items: Supporter[] }>('/admin/supporters'), retry: false })

export function useSaveSupporter() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<Supporter>) => api<{ id: string }>('/admin/supporters', { method: 'PUT', json: input }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-supporters'] })
      client.invalidateQueries({ queryKey: ['supporters'] })
    },
  })
}

export function useRetireSupporter() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/supporters/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-supporters'] })
      client.invalidateQueries({ queryKey: ['supporters'] })
    },
  })
}

// Downloads the member's own data as a JSON file. Fetched directly rather
// than through api(): the response is a file, not a JSON body to parse.
async function downloadExport(): Promise<void> {
  const response = await fetch('/api/account/export', {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  })
  if (!response.ok) throw await readError(response)
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const date = new Date().toISOString().slice(0, 10)
  const link = document.createElement('a')
  link.href = url
  link.download = `kinthos-export-${date}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before the URL is freed.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const useExportData = () => useMutation({ mutationFn: downloadExport })

export function useDeleteAccount() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ ok: boolean; at: number }>('/account', { method: 'DELETE' }),
    onSuccess: () => client.clear(),
  })
}

export const useMonitor = () =>
  useQuery({ queryKey: ['monitor'], queryFn: () => api<MonitorStatus>('/admin/monitor'), retry: false, refetchInterval: 30_000 })

export const useModels = () =>
  useQuery({ queryKey: ['models'], queryFn: () => api<{ items: ModelInfo[]; error?: string }>('/models'), staleTime: 60_000 })
export const useConversations = () => useQuery({ queryKey: ['conversations'], queryFn: () => api<{ items: Conversation[] }>('/conversations') })
export const useConversation = (id: string | undefined) =>
  useQuery({
    queryKey: ['conversation', id],
    queryFn: () => api<ConversationPage>(`/conversations/${id}`),
    enabled: Boolean(id),
    staleTime: 60_000,
    // A missing chat is an answer, not a hiccup.
    retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status < 500),
  })

export function useRenameConversation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api<{ conversation: Conversation }>(`/conversations/${id}`, { method: 'PATCH', json: { title } }),
    onSuccess: ({ conversation }) => {
      client.setQueryData<{ items: Conversation[] }>(['conversations'], (old) => old && { items: old.items.map((c) => (c.id === conversation.id ? conversation : c)) })
      client.setQueryData<ConversationPage>(['conversation', conversation.id], (old) => old && { ...old, conversation })
    },
  })
}

export function useSetConversationModel() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, model }: { id: string; model: string }) => api<{ conversation: Conversation }>(`/conversations/${id}`, { method: 'PATCH', json: { model } }),
    onMutate: ({ id, model }) => {
      client.setQueryData<ConversationPage>(['conversation', id], (old) => old && { ...old, conversation: { ...old.conversation, model } })
    },
  })
}

export function useDeleteConversation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      client.setQueryData<{ items: Conversation[] }>(['conversations'], (old) => old && { items: old.items.filter((c) => c.id !== id) })
      client.removeQueries({ queryKey: ['conversation', id] })
    },
  })
}

export function useDeleteAllConversations() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api('/account/conversations', { method: 'DELETE' }),
    onSuccess: () => {
      client.setQueryData(['conversations'], { items: [] })
      client.removeQueries({ queryKey: ['conversation'] })
    },
  })
}
