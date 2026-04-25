# chat-module

Reusable chat backend extracted from `kangnam-client`. Designed as a Cargo workspace with feature-gated crates so consumers can pull only what they need.

## Crates

| Crate | Status | Purpose |
| --- | --- | --- |
| `chat-core` | scaffolded | Pure domain: conversation/message models, JSON-RPC types |
| `chat-session` | planned | CLI session manager + streaming sink trait |
| `chat-rpc` | planned | JSON-RPC handlers |
| `chat-server` | planned | Axum WebSocket server |
| `chat-tauri` | planned | Tauri command bindings |
| `chat` | planned | Umbrella facade with feature flags |

## Usage (planned)

```toml
[dependencies]
chat = { path = "../chat-module/crates/chat", features = ["tauri"] }
```

## Status

Phase 1: extract `chat-core` (DB + RPC types).
