/**
 * Hooks for wiring a [`ChatApi`] into React state.
 *
 * Hosts that have their own state management (Redux, Zustand, etc.)
 * should call the api directly instead — these hooks are convenience
 * wrappers for the common case of "drop a chat into a page and let
 * it manage its own message list".
 */

import { useEffect, useRef, useState } from 'react'

import type { ChatApi } from '../api'
import type {
  PermissionRequestPayload,
  UnifiedMessage,
} from '../types'

export interface UseChatStreamResult {
  messages: UnifiedMessage[]
  /** True between sending and the next `turn_end`. */
  isStreaming: boolean
  /** Pending permission request, if any — host renders a confirm dialog. */
  pendingPermission: PermissionRequestPayload | null
  /** Resolve a pending permission. */
  respondToPermission: (id: string, allowed: boolean) => Promise<void>
  /** Send a user message; appends a `user_message` entry locally. */
  send: (sessionId: string, text: string) => Promise<void>
  /** Reset the local message buffer (e.g. when switching conversations). */
  reset: () => void
}

/**
 * Subscribe to `cli.stream` events from `api`, accumulate them into
 * a React state list, track streaming state, and expose `send` /
 * `respondToPermission` helpers.
 *
 * The hook does NOT manage `startSession` — call `api.startSession`
 * yourself once and pass the returned id into `send`. This matches
 * the typical UX where the workdir is chosen separately from the
 * chat itself.
 */
export function useChatStream(api: ChatApi): UseChatStreamResult {
  const [messages, setMessages] = useState<UnifiedMessage[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [pendingPermission, setPendingPermission] =
    useState<PermissionRequestPayload | null>(null)

  // Use refs so the unsub callbacks always see the current setters
  // even if React batches across re-renders.
  const apiRef = useRef(api)
  apiRef.current = api

  useEffect(() => {
    const offMessage = api.onMessage((msg) => {
      setMessages((prev) => [...prev, msg])
      if (msg.type === 'turn_end' || msg.type === 'error') {
        setIsStreaming(false)
      }
    })
    const offPermission = api.onPermissionRequest((req) => {
      setPendingPermission(req)
    })
    return () => {
      offMessage()
      offPermission()
    }
  }, [api])

  return {
    messages,
    isStreaming,
    pendingPermission,
    respondToPermission: async (id, allowed) => {
      await apiRef.current.permissionResponse(id, allowed)
      setPendingPermission((curr) => (curr?.id === id ? null : curr))
    },
    send: async (sessionId, text) => {
      setMessages((prev) => [...prev, { type: 'user_message', text }])
      setIsStreaming(true)
      await apiRef.current.sendMessage(sessionId, text)
    },
    reset: () => {
      setMessages([])
      setIsStreaming(false)
      setPendingPermission(null)
    },
  }
}
