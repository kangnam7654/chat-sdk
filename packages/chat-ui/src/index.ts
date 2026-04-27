/**
 * @kangnam/chat-ui — React components and JSON-RPC transport for the
 * `chat-module` backend (chat-server crate).
 *
 * Quick start:
 *
 * ```tsx
 * import { createChatApi, useChatStream, MessageRenderer } from '@kangnam/chat-ui'
 *
 * const api = createChatApi({ url: 'ws://localhost:3001/ws' })
 *
 * function Chat({ sessionId }: { sessionId: string }) {
 *   const { messages, isStreaming, send } = useChatStream(api)
 *   return (
 *     <>
 *       {messages.map((m, i) => (
 *         <MessageRenderer
 *           key={i}
 *           message={m}
 *           isLast={i === messages.length - 1}
 *           isStreaming={isStreaming}
 *         />
 *       ))}
 *       <button onClick={() => send(sessionId, 'hi')}>send</button>
 *     </>
 *   )
 * }
 * ```
 */

export * from './api'
export * from './components'
export * from './hooks'
export * from './rpc'
export * from './types'
