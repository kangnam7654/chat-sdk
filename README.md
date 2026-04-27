# chat-sdk

Reusable chat module — Rust backend + React frontend in one repo. Drop into any project that needs an agent-CLI chat (Claude Code / Codex) over WebSocket.

## Layout

```
chat-sdk/
├── crates/                Rust workspace
│   ├── chat-core            Domain types + DB (rusqlite)
│   ├── chat-agent           CLI session manager (Claude/Codex)
│   ├── chat-rpc             JSON-RPC handlers
│   ├── chat-server          Axum WebSocket + MCP server
│   └── chat                 Umbrella facade (feature flags)
└── packages/
    └── chat-ui              @kangnam/chat-ui — React components + WS transport
```

## Backend (Rust)

```toml
# Cargo.toml — pick your features
chat = { path = "...", features = ["server"] }   # full stack (default)
chat = { path = "...", features = ["rpc"], default-features = false }
chat = { path = "...", features = ["agent"], default-features = false }
chat = { path = "...", default-features = false }   # core only (DB + types)
```

```rust
use chat::server::{ServerContext, ServerConfig, start, broadcast};
use chat::agent::CliManager;

let (broadcast_tx, _) = broadcast::create_channel();
let (enhanced_tx, _) = broadcast::create_enhanced_channel();
let ctx = Arc::new(ServerContext { /* ... */ });
chat::server::start(ctx, ServerConfig {
    port: 3001,
    static_dir: None,
    server_name: "my-app".into(),
    server_version: "0.1.0".into(),
    mcp_tool_namespace: "my-app".into(),
}).await?;
```

## Frontend (React)

```json
// package.json
"@kangnam/chat-ui": "file:../chat-sdk/packages/chat-ui"
```

```tsx
import { createChatApi, useChatStream, MessageRenderer } from '@kangnam/chat-ui'

const api = createChatApi({ url: 'ws://localhost:3001/ws' })

export function Chat({ sessionId }: { sessionId: string }) {
  const { messages, isStreaming, send } = useChatStream(api)
  return (
    <>
      {messages.map((m, i) => (
        <MessageRenderer key={i} message={m} isLast={i === messages.length - 1} isStreaming={isStreaming} />
      ))}
      <button onClick={() => send(sessionId, 'hi')}>send</button>
    </>
  )
}
```

## Why one repo?

Rust types in `chat-core` and TS types in `@kangnam/chat-ui/types` must stay in lockstep — a `UnifiedMessage` variant added on the Rust side must land on the TS side in the same change. One repo = one PR for both. Two repos = manual version dance.

Publishing is independent: `cargo publish` for the crate, `npm publish` for the package.

## Status

| Crate / Package | Status |
| --- | --- |
| chat-core | ✅ shipped |
| chat-agent | ✅ shipped (uses llm-router cli_utils) |
| chat-rpc | ✅ shipped |
| chat-server | ✅ shipped |
| chat (umbrella) | ✅ shipped |
| @kangnam/chat-ui | ✅ shipped — transport, types, MessageRenderer, useChatStream |

Pending: ChatView and other store-coupled components (StatusBar, SafetyDialog, ChatSearchBar) still live in the kangnam-client app; extracting them needs a store-agnostic refactor.

## License

MIT
