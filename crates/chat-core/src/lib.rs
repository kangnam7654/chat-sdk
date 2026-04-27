//! Pure domain layer for the chat module.
//!
//! Contents:
//! - [`conversations`] — conversation/message models + SQLite persistence (rusqlite).
//! - [`json_rpc`] — JSON-RPC 2.0 request/response/notification types.
//! - [`migrations`] — minimal DDL for the chat tables (idempotent).
//!
//! No async runtime, no Tauri, no network — embed it anywhere.

pub mod conversations;
pub mod export;
pub mod json_rpc;
pub mod migrations;
