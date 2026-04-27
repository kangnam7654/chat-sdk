/**
 * High-level client for the `cli.*` JSON-RPC methods exposed by the
 * `chat-server` crate over WebSocket.
 *
 * Construct one [`ChatApi`] per WebSocket connection. The api owns
 * the underlying [`RpcClient`]; the connection is established on
 * construction and auto-reconnects.
 *
 * For the typical case (one server at one URL) call
 * [`createChatApi`] once at app startup and pass the returned object
 * down through context or props.
 */

import { RpcClient, createWsTransport } from '../rpc'
import type {
  CliStatus,
  PermissionRequestPayload,
  ProviderMeta,
  UnifiedMessage,
} from '../types'

export interface ChatApi {
  listProviders(): Promise<ProviderMeta[]>
  checkInstalled(provider: string): Promise<CliStatus>
  install(provider: string): Promise<void>
  startSession(
    provider: string,
    workingDir?: string,
    model?: string | null,
  ): Promise<string>
  sendMessage(sessionId: string, message: string): Promise<void>
  permissionResponse(id: string, allowed: boolean): Promise<void>
  stopSession(sessionId: string): Promise<void>
  /** Subscribe to `cli.stream` notifications. Returns unsubscribe. */
  onMessage(callback: (msg: UnifiedMessage) => void): () => void
  /** Subscribe to `cli.permissionRequest` notifications. Returns unsubscribe. */
  onPermissionRequest(callback: (req: PermissionRequestPayload) => void): () => void
  /** Subscribe to `cli.enhanced` notifications. Returns unsubscribe. */
  onEnhanced(callback: (event: Record<string, unknown>) => void): () => void
}

export interface CreateChatApiOptions {
  /** WebSocket URL of the chat-server. e.g. `ws://localhost:3001/ws` */
  url: string
}

export function createChatApi(options: CreateChatApiOptions): ChatApi {
  const transport = createWsTransport(options.url)
  const rpc = new RpcClient(transport)

  return {
    listProviders: () => rpc.call<ProviderMeta[]>('cli.listProviders'),
    checkInstalled: (provider) => rpc.call<CliStatus>('cli.checkInstalled', { provider }),
    install: (provider) => rpc.call<void>('cli.install', { provider }),
    startSession: (provider, workingDir, model) =>
      rpc.call<string>('cli.startSession', {
        provider,
        ...(workingDir && { workingDir }),
        ...(model && { model }),
      }),
    sendMessage: (sessionId, message) =>
      rpc.call<void>('cli.sendMessage', { sessionId, message }),
    permissionResponse: (id, allowed) =>
      rpc.call<void>('cli.permissionResponse', { id, allowed }),
    stopSession: (sessionId) =>
      rpc.call<void>('cli.stopSession', { sessionId }),

    onMessage: (callback) =>
      rpc.onNotification((method, params) => {
        if (method === 'cli.stream') callback(params as UnifiedMessage)
      }),
    onPermissionRequest: (callback) =>
      rpc.onNotification((method, params) => {
        if (method === 'cli.permissionRequest') {
          callback(params as PermissionRequestPayload)
        }
      }),
    onEnhanced: (callback) =>
      rpc.onNotification((method, params) => {
        if (method === 'cli.enhanced') callback(params as Record<string, unknown>)
      }),
  }
}
