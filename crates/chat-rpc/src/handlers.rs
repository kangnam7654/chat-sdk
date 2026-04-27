//! Concrete JSON-RPC method handlers.
//!
//! Each handler returns `RpcResult` (a `serde_json::Value` payload or a
//! [`JsonRpcError`]). The dispatcher in [`crate::dispatch`] wraps the
//! returned payload into a full `JsonRpcResponse`.

use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use chat_core::conversations;
use chat_core::json_rpc::JsonRpcError;
use serde::Deserialize;

use crate::DispatchContext;

type RpcResult = Result<serde_json::Value, JsonRpcError>;

fn now_ts() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub async fn list_providers() -> RpcResult {
    let providers = chat_agent::registry::CliRegistry::known_providers();
    serde_json::to_value(providers).map_err(|e| JsonRpcError::internal(&e.to_string()))
}

pub async fn check_installed(
    params: Option<serde_json::Value>,
    ctx: &DispatchContext<'_>,
) -> RpcResult {
    let p: ProviderParam = parse_params(params)?;
    let manager = ctx.cli_manager.lock().await;
    let status = manager
        .check_installed(&p.provider)
        .await
        .map_err(|e| JsonRpcError::internal(&e))?;
    serde_json::to_value(status).map_err(|e| JsonRpcError::internal(&e.to_string()))
}

pub async fn install(params: Option<serde_json::Value>, ctx: &DispatchContext<'_>) -> RpcResult {
    let p: ProviderParam = parse_params(params)?;
    let manager = ctx.cli_manager.lock().await;
    manager
        .install_cli(&p.provider)
        .await
        .map_err(|e| JsonRpcError::internal(&e))?;
    Ok(serde_json::Value::Null)
}

pub async fn start_session(
    params: Option<serde_json::Value>,
    ctx: &DispatchContext<'_>,
) -> RpcResult {
    let p: StartSessionParams = parse_params(params)?;

    let working_dir = match p.working_dir {
        Some(ref dir) => {
            let path = PathBuf::from(dir);
            if !path.is_dir() {
                return Err(JsonRpcError::dir_not_found(dir));
            }
            path
        }
        None => dirs::home_dir().unwrap_or_else(|| PathBuf::from("/tmp")),
    };

    let session_id = uuid::Uuid::new_v4().to_string();

    // NOTE: conversation DB row is created lazily on first message
    // (send_message), not here. Prevents empty "New Chat" entries on
    // every app launch.

    let sink = (ctx.make_sink)();
    let manager = ctx.cli_manager.lock().await;
    manager
        .start_session(&p.provider, &working_dir, &session_id, sink, p.model)
        .await
        .map_err(|e| JsonRpcError::internal(&e))?;

    Ok(serde_json::Value::String(session_id))
}

pub async fn send_message(
    params: Option<serde_json::Value>,
    ctx: &DispatchContext<'_>,
) -> RpcResult {
    let p: SendMessageParams = parse_params(params)?;

    // Lazy conversation creation + persist user message.
    {
        let db = ctx
            .db
            .lock()
            .map_err(|e| JsonRpcError::internal(&e.to_string()))?;
        let exists: bool = db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM conversations WHERE id = ?1)",
                rusqlite::params![p.session_id],
                |r| r.get(0),
            )
            .unwrap_or(false);
        if !exists {
            let now = now_ts();
            let _ = db.execute(
                "INSERT INTO conversations (id, title, cli_provider, created_at, updated_at) \
                 VALUES (?1, 'New Chat', 'claude', ?2, ?3)",
                rusqlite::params![p.session_id, now, now],
            );
        }
        let _ = conversations::add_message(
            &db,
            &p.session_id,
            "user",
            &p.message,
            None,
            None,
            None,
            None,
            None,
        );
        let _ = conversations::auto_title_if_needed(&db, &p.session_id, &p.message);
    }

    let sink = (ctx.make_sink)();
    let manager = ctx.cli_manager.lock().await;
    manager
        .send_message(&p.session_id, &p.message, sink)
        .await
        .map_err(|e| JsonRpcError::internal(&e))?;
    Ok(serde_json::Value::Null)
}

pub async fn permission_response(
    params: Option<serde_json::Value>,
    ctx: &DispatchContext<'_>,
) -> RpcResult {
    let p: PermissionResponseParams = parse_params(params)?;

    let tx = {
        let mut pending = ctx.pending_permissions.lock().await;
        pending.remove(&p.id)
    };

    match tx {
        Some(sender) => {
            let _ = sender.send(p.allowed);
            Ok(serde_json::Value::Null)
        }
        None => Err(JsonRpcError::internal(&format!(
            "No pending permission request with id: {}",
            p.id
        ))),
    }
}

pub async fn stop_session(
    params: Option<serde_json::Value>,
    ctx: &DispatchContext<'_>,
) -> RpcResult {
    let p: SessionParam = parse_params(params)?;
    let manager = ctx.cli_manager.lock().await;
    manager
        .stop_session(&p.session_id)
        .await
        .map_err(|e| JsonRpcError::internal(&e))?;
    Ok(serde_json::Value::Null)
}

// -- Param types --

#[derive(Deserialize)]
struct ProviderParam {
    provider: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StartSessionParams {
    provider: String,
    working_dir: Option<String>,
    model: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SendMessageParams {
    session_id: String,
    message: String,
}

#[derive(Deserialize)]
struct PermissionResponseParams {
    id: String,
    allowed: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionParam {
    session_id: String,
}

fn parse_params<T: serde::de::DeserializeOwned>(
    params: Option<serde_json::Value>,
) -> Result<T, JsonRpcError> {
    let value = params.unwrap_or(serde_json::Value::Object(serde_json::Map::new()));
    serde_json::from_value(value).map_err(|e| JsonRpcError::invalid_params(&e.to_string()))
}
