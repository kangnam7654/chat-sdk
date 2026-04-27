//! WebSocket handler — multiplexes JSON-RPC requests/responses with
//! broadcast notifications on a single socket per client.

use std::sync::Arc;

use axum::{
    extract::{
        ws::{Message, WebSocket},
        State, WebSocketUpgrade,
    },
    response::IntoResponse,
};
use chat_core::json_rpc::JsonRpcRequest;
use futures::{SinkExt, StreamExt};
use tokio::sync::mpsc;

use crate::broadcast::BroadcastSink;
use crate::ServerContext;

pub(crate) async fn ws_handler(
    ws: WebSocketUpgrade,
    State(ctx): State<Arc<ServerContext>>,
) -> impl IntoResponse {
    ws.on_upgrade(|socket| handle_socket(socket, ctx))
}

async fn handle_socket(socket: WebSocket, ctx: Arc<ServerContext>) {
    let (mut ws_sender, mut ws_receiver) = socket.split();

    // Internal channel: handlers + broadcast forwarders → WS sender.
    let (outbound_tx, mut outbound_rx) = mpsc::channel::<String>(64);

    let send_task = tokio::spawn(async move {
        while let Some(text) = outbound_rx.recv().await {
            if ws_sender.send(Message::Text(text.into())).await.is_err() {
                break;
            }
        }
    });

    // Forward unified-event broadcast → outbound.
    let mut broadcast_rx = ctx.broadcast_tx.subscribe();
    let notify_tx = outbound_tx.clone();
    let notify_task = tokio::spawn(async move {
        while let Ok(notification) = broadcast_rx.recv().await {
            if let Ok(text) = serde_json::to_string(&notification) {
                if notify_tx.send(text).await.is_err() {
                    break;
                }
            }
        }
    });

    // Forward Claude-enhanced broadcast → outbound.
    let mut enhanced_rx = ctx.enhanced_broadcast_tx.subscribe();
    let enhanced_notify_tx = outbound_tx.clone();
    let enhanced_task = tokio::spawn(async move {
        while let Ok(notification) = enhanced_rx.recv().await {
            if let Ok(text) = serde_json::to_string(&notification) {
                if enhanced_notify_tx.send(text).await.is_err() {
                    break;
                }
            }
        }
    });

    // Main loop: receive JSON-RPC → dispatch via chat-rpc → reply.
    while let Some(Ok(msg)) = ws_receiver.next().await {
        match msg {
            Message::Text(text) => {
                let text_str: &str = &text;
                if let Ok(request) = serde_json::from_str::<JsonRpcRequest>(text_str) {
                    let make_sink = || -> Arc<dyn chat_agent::AgentEventSink> {
                        Arc::new(BroadcastSink::new(
                            ctx.broadcast_tx.clone(),
                            Some(ctx.enhanced_broadcast_tx.clone()),
                        ))
                    };
                    let dispatch_ctx = chat_rpc::DispatchContext {
                        cli_manager: &ctx.cli_manager,
                        db: &ctx.db,
                        pending_permissions: &ctx.pending_permissions,
                        make_sink: &make_sink,
                    };
                    let response = chat_rpc::dispatch(request, dispatch_ctx).await;
                    if let Ok(response_text) = serde_json::to_string(&response) {
                        if outbound_tx.send(response_text).await.is_err() {
                            break;
                        }
                    }
                }
            }
            Message::Close(_) => break,
            _ => {}
        }
    }

    enhanced_task.abort();
    notify_task.abort();
    send_task.abort();
}
