/**
 * Type definitions mirroring the chat-agent / chat-core Rust crates.
 * These match the JSON shapes emitted on the wire by the chat-server
 * crate's `cli.stream` and `cli.enhanced` notifications.
 */

export interface Conversation {
  id: string
  title: string
  cli_provider: string
  model: string | null
  pinned: number
  created_at: number
  updated_at: number
}

export interface Message {
  id: string
  conversation_id: string
  role: string
  content: string
  tool_use_id: string | null
  tool_name: string | null
  tool_args: string | null
  token_count: number | null
  attachments: string | null
  created_at: number
}

export interface SearchResult {
  messageId: string
  conversationId: string
  conversationTitle: string
  content: string
  role: string
  createdAt: number
}

export interface CliStatus {
  provider: string
  installed: boolean
  version: string | null
  path: string | null
  authenticated: boolean
}

export interface ProviderMeta {
  name: string
  display_name: string
  description: string
  install_hint: string
}

/** Unified semantic events from the agent stream. */
export type UnifiedMessage =
  | { type: 'user_message'; text: string }
  | { type: 'text_delta'; text: string }
  | { type: 'tool_use_start'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; output: string; is_error: boolean }
  | { type: 'permission_request'; id: string; tool: string; description: string; diff?: string }
  | { type: 'agent_start'; id: string; name: string; description: string }
  | { type: 'agent_progress'; id: string; message: string }
  | { type: 'agent_end'; id: string; result: string }
  | { type: 'skill_invoked'; name: string; args?: string }
  | { type: 'turn_end'; usage?: { input_tokens: number; output_tokens: number } }
  | { type: 'error'; message: string }
  | { type: 'session_init'; session_id: string }

/** Permission request payload broadcast on the `cli.permissionRequest` channel. */
export interface PermissionRequestPayload {
  id: string
  tool: string
  description: string
  input?: unknown
}

/** Claude-specific enhanced events. */
export interface SessionMeta {
  session_id: string
  tools: string[]
  skills: string[]
  slash_commands: string[]
  agents: string[]
  plugins: { name: string; path: string }[]
  mcp_servers: { name: string; status: string }[]
  model: string
  permission_mode: string
  cwd: string
  claude_code_version: string
}

export interface TaskState {
  task_id: string
  description: string
  task_type: string
  status: 'running' | 'completed' | 'failed' | 'stopped'
  summary?: string
}

export interface RateLimitInfo {
  status: string
  utilization: number | null
  rate_limit_type: string
}

export interface ResultSummary {
  cost_usd: number | null
  duration_ms: number | null
  num_turns: number | null
}

/**
 * Optional host-provided handle for conversation persistence. The
 * server already persists messages on `TurnEnd`, but the UI needs to
 * list / load past conversations on demand. Hosts that want this UX
 * pass a ConversationApi to <ChatView>.
 */
export interface ConversationApi {
  list(): Promise<Conversation[]>
  getMessages(id: string): Promise<Message[]>
  delete(id: string): Promise<void>
  updateTitle(id: string, title: string): Promise<void>
  togglePin(id: string): Promise<void>
}
